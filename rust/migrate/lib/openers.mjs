// How the functions that open a WebSocket are called, in a TypeScript package
// or in its generated twin.
import { feedWith, sessionWith } from "./play.mjs";
import { FEEDS, SESSIONS } from "./scenarios.mjs";

/** How each feed is had from a client. */
const FEED_MAKERS = {
  "fireworks-transcription": ({ createFireworks }, { apiKey, ...options }) => {
    const { audio } = createFireworks({ apiKey }).inference.v1;
    const session = audio.transcriptions.streaming(options);
    return {
      sendAudio: (bytes) => session.send(bytes),
      clearState: (id) => session.clearState(id),
      trace: (id) => session.trace(id),
      finish: () => session.close(),
      // The package leaves that to the server.
      close: () => {},
      [Symbol.asyncIterator]: () => session[Symbol.asyncIterator](),
    };
  },
  "xai-feed": ({ createXai }, { apiKey, baseURL, ...options }) =>
    createXai({ apiKey, baseURL }).ws.v1.realtime(options),
};

/**
 * What opens a session or a feed for `play`. `load(provider, module)` answers
 * a module of the package: `index` or `realtime`.
 */
export async function openerOf(kind, load) {
  if (FEEDS[kind] !== undefined) {
    const exported = await load(FEEDS[kind].provider, "index");
    return feedWith((options) => FEED_MAKERS[kind](exported, options));
  }
  const { provider, connect, listener } = SESSIONS[kind];
  const exported = await load(provider, "realtime");
  return sessionWith(exported[connect], listener);
}

/** How many scenarios are played at a time. */
const AT_ONCE = 24;

/** Do `work` with every item, several at a time, and keep their order. */
export async function eachOf(items, work) {
  const results = [];
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, worker));
  return results;
}
