// What one worker knows about the test file it is running: which test is in
// progress, every endpoint call made so far and every recorded exchange
// replayed. The other worker modules add to it; `flush` writes it out.
import { AsyncLocalStorage } from "node:async_hooks";

import { unknownClasses } from "./encode.mjs";
import { writeLine } from "./sink.mjs";

/**
 * The endpoint call in progress, for anything that runs inside it: a nested
 * endpoint call reads its parent here, and a Polly request its owner. The
 * store is `{ record, parent }`, `parent` being the store of the call this
 * one was made from.
 */
export const callScope = new AsyncLocalStorage();

/**
 * The real clock, kept from before any test can pin `Date.now`. The runner
 * uses the time a worker lived to tell a timestamp of this run from a
 * recorded one; nothing else about time is written down.
 */
const wallClock = Date.now;

/** Calls and exchanges made outside a test: a hook or the file's own body. */
const OUTSIDE = "\0outside";

const state = {
  file: undefined,
  testName: null,
  counters: new Map(),
  records: [],
  loose: [],
  reads: [],
  clients: [],
};

/** Start a test file. */
export function beginFile(file) {
  state.file = file;
  writeLine({ t: "file", file, at: wallClock() });
}

/** The repository-relative path of the test file being run. */
export function currentFile() {
  return state.file;
}

/** The test in progress, or null between tests. */
export function currentTestName() {
  return state.testName;
}

export function enterTest(name) {
  state.testName = name;
}

export function leaveTest() {
  state.testName = null;
}

function counterFor(testName) {
  const key = testName ?? OUTSIDE;
  let counter = state.counters.get(key);
  if (!counter) {
    counter = { calls: 0, exchanges: 0 };
    state.counters.set(key, counter);
  }
  return counter;
}

/** The promises of byte reads that have to finish before a flush. */
export function pendingReads() {
  return state.reads;
}

/** Remember one provider instance: its factory and the options it got. */
export function addClient(provider, factory, args) {
  const client = { index: state.clients.length, provider, factory, args };
  state.clients.push(client);
  return client;
}

/**
 * Open the record of a call that is about to run. A call made from inside
 * another belongs to its parent's test, so the pair `test, parent` always
 * names a record that exists. `seq` counts the calls of one test from 0, in
 * the order they started, and `fileSeq` counts every call of the file the
 * same way.
 */
export function openCall(fields, parentStore) {
  const parent = parentStore?.record;
  const testName = parent ? parent.testName : state.testName;
  const record = {
    testName,
    seq: counterFor(testName).calls++,
    fileSeq: state.records.length,
    parent: parent ? parent.seq : null,
    ...fields,
    outcome: undefined,
    exchanges: [],
    revision: 1,
    written: 0,
  };
  state.records.push(record);
  return record;
}

/** Say that a record changed, so the next flush writes it again. */
export function touch(record) {
  record.revision++;
}

/**
 * A recorded exchange that is about to be replayed. It is listed under the
 * call it was made from and under every call that one is nested in, so each
 * record holds everything its call consumed; `call` names the innermost.
 * Outside any call it is kept as an unattributed exchange of the test.
 */
export function openExchange(fields) {
  const store = callScope.getStore();
  const testName = store ? store.record.testName : state.testName;
  const exchange = {
    n: counterFor(testName).exchanges++,
    call: store ? store.record.seq : null,
    ...fields,
  };
  const owners = [];
  for (let scope = store; scope; scope = scope.parent) {
    scope.record.exchanges.push(exchange);
    touch(scope.record);
    owners.push(scope.record);
  }
  let loose;
  if (owners.length === 0) {
    loose = { testName, exchange, revision: 1, written: 0 };
    state.loose.push(loose);
  }
  return { exchange, owners, loose };
}

/** Say that an exchange changed: its answer arrived or it failed. */
export function touchExchange(handle) {
  for (const record of handle.owners) touch(record);
  if (handle.loose) handle.loose.revision++;
}

function callLine(record) {
  return {
    t: "call",
    test: record.testName,
    seq: record.seq,
    fileSeq: record.fileSeq,
    parent: record.parent,
    provider: record.provider,
    accessPath: record.accessPath,
    paths: record.paths,
    client: record.client,
    args: record.args,
    pinned: record.pinned,
    outcome: record.outcome ?? { pending: true },
    exchanges: record.exchanges,
  };
}

function writeChangedCalls() {
  for (const record of state.records) {
    if (record.written === record.revision) continue;
    record.written = record.revision;
    writeLine(callLine(record));
  }
}

function writeChangedLooseExchanges() {
  for (const loose of state.loose) {
    if (loose.written === loose.revision) continue;
    loose.written = loose.revision;
    writeLine({ t: "exchange", test: loose.testName, ...loose.exchange });
  }
}

function writeNewClients() {
  for (const client of state.clients) {
    if (client.written) continue;
    client.written = true;
    writeLine({
      t: "client",
      index: client.index,
      provider: client.provider,
      factory: client.factory,
      args: client.args,
    });
  }
}

/**
 * Write every record that changed since it was last written. A record is
 * written again when it changes later (a call that settles after its test,
 * a stream read on), and the runner keeps the last line of each.
 */
export async function flush() {
  const reads = state.reads.splice(0);
  await Promise.allSettled(reads);
  writeNewClients();
  writeChangedCalls();
  writeChangedLooseExchanges();
}

/** The last flush of a test file, and what the encoder had no rule for. */
export async function endFile() {
  await flush();
  if (unknownClasses.size > 0) {
    writeLine({ t: "classes", counts: Object.fromEntries(unknownClasses) });
  }
  writeLine({ t: "end", file: state.file, at: wallClock() });
}
