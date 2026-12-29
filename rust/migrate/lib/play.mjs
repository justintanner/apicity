// Play one scenario of a WebSocket session: a scripted server on one side, a
// function of a package on the other.
import { setTimeout as sleep } from "node:timers/promises";

import { describeBytes, describeError } from "./capture.mjs";
import { ScriptedServer } from "./scripted-server.mjs";

/**
 * A step is over when nothing has happened for this many looks, each a while
 * after the last. Every look lets the event loop go round, so a busy one does
 * not make a step look quiet.
 */
const LOOKS = 8;
const BETWEEN_LOOKS_MS = 5;

/** How many looks a goodbye may take to come through on both sides. */
const MOST_LOOKS = 400;

/** Stands for the server's address in the options of a scenario. */
const PLACE = "$PLACE";

/** An event as JSON has it: bytes are written as `$bytes`. */
export function plain(value) {
  if (value instanceof Uint8Array) {
    return { $bytes: describeBytes(value, { as: "Uint8Array" }) };
  }
  if (Array.isArray(value)) return value.map(plain);
  if (value === null || typeof value !== "object") return value;
  const fields = Object.entries(value);
  return Object.fromEntries(fields.map(([key, item]) => [key, plain(item)]));
}

/** The other way round. */
function revived(value) {
  if (Array.isArray(value)) return value.map(revived);
  if (value === null || typeof value !== "object") return value;
  if (value.$bytes !== undefined) {
    return new Uint8Array(Buffer.from(value.$bytes.base64, "base64"));
  }
  const fields = Object.entries(value);
  return Object.fromEntries(fields.map(([key, item]) => [key, revived(item)]));
}

const audioOf = ({ base64 }) => new Uint8Array(Buffer.from(base64, "base64"));

/** What a caller can do with a connection. */
const DEEDS = {
  send: (connection, { event }) => connection.send(revived(event)),
  audio: (connection, step) =>
    connection.sendAudio(audioOf(step), step.options),
  commit: (connection) => connection.commit(),
  clear: (connection, { id }) => connection.clearState(id),
  trace: (connection, { id }) => connection.trace(id),
  finish: (connection) => connection.finish(),
  close: (connection) => connection.close(),
};

/** What the caller of a session hears, in the order it comes. */
class Listener {
  heard = [];

  callbacks(name) {
    return {
      [name]: (event) => this.heard.push({ event: plain(event) }),
      onError: (error) => this.heard.push({ error: describeError(error) }),
      onClose: (...told) => {
        this.closed = told;
      },
    };
  }

  /** Hear what a connection says that is looped over. */
  async follow(connection) {
    for await (const event of connection) {
      this.heard.push({ event: plain(event) });
    }
    this.closed = [];
  }
}

/**
 * What there is so far: how much was heard and seen, and whether either side
 * knows that the other is gone.
 */
const stateOf = (server, listener) => ({
  heard: listener.heard.length,
  seen: server.frames.length,
  over: listener.closed === undefined ? undefined : true,
  left: server.left === undefined ? undefined : true,
});

/** Wait until nothing has happened for a while. */
async function settle(server, listener) {
  const look = () => JSON.stringify(stateOf(server, listener));
  let before = look();
  for (let quiet = 0; quiet < LOOKS; quiet += 1) {
    await sleep(BETWEEN_LOOKS_MS);
    const now = look();
    if (now !== before) quiet = -1;
    before = now;
  }
}

async function until(isOver) {
  for (let looks = 0; !isOver() && looks < MOST_LOOKS; looks += 1) {
    await sleep(BETWEEN_LOOKS_MS);
  }
}

const hasLeft = (server) =>
  server.socket === undefined || server.left !== undefined;

/** Wait until each side knows that the other is gone. */
const part = (server, listener) =>
  until(() => listener.closed !== undefined && hasLeft(server));

/** Opens a session: `connect` is handed callbacks, `name` the one for events. */
export const sessionWith = (connect, name) => (options, listener) =>
  connect({ ...options, ...listener.callbacks(name) });

/**
 * Opens a feed: `make` answers a connection before the socket is open, and
 * says nothing when it never will be.
 */
export const feedWith = (make) => async (options, listener, server) => {
  const connection = make(options);
  void listener.follow(connection);
  await until(
    () => server.socket !== undefined || listener.closed !== undefined
  );
  await settle(server, listener);
  if (listener.closed !== undefined) throw new NeverOpen();
  return connection;
};

/** A feed that ends before it began. */
class NeverOpen extends Error {}

/** The steps that end a connection. */
const GOODBYES = new Set(["close", "drop", "reset"]);

function placed(value, port) {
  const text = JSON.stringify(value).replaceAll(PLACE, `127.0.0.1:${port}`);
  return JSON.parse(text);
}

/** Take a step; answers it with what it led to. */
async function take(step, server, connection, listener) {
  let fails;
  try {
    if (step.server !== undefined) server.act(step);
    else DEEDS[step.client](connection, step);
  } catch (error) {
    fails = describeError(error);
  }
  if (GOODBYES.has(step.server ?? step.client)) await part(server, listener);
  await settle(server, listener);
  return { ...step, ...stateOf(server, listener), fails };
}

/** Why there was no socket: `null` when the package does not say. */
const failureOf = (error) =>
  error instanceof NeverOpen ? null : describeError(error);

/**
 * Play `scenario`: `{options, answer, steps}`. Answers the scenario with what
 * came of it: `fails`, the error the socket did not open for; else `heard`,
 * `closed` and, with every step, how much had been heard and seen after it.
 * `saw` is what the server knows.
 */
export async function play(open, scenario) {
  const server = new ScriptedServer(scenario.answer ?? {});
  const port = await server.listen();
  if (scenario.answer === undefined) await server.stop();
  const listener = new Listener();
  const options = placed(scenario.options, port);
  try {
    const connection = await open(options, listener, server);
    const steps = [];
    for (const step of scenario.steps ?? []) {
      steps.push(await take(step, server, connection, listener));
    }
    connection.close();
    await part(server, listener);
    const { heard, closed } = listener;
    return { ...scenario, steps, heard, closed, saw: server.seen() };
  } catch (error) {
    await until(() => hasLeft(server));
    return { ...scenario, fails: failureOf(error), saw: server.seen() };
  } finally {
    if (scenario.answer !== undefined) await server.stop();
  }
}
