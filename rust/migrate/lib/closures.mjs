// The variables a function can see, which only the debugger can tell.
import inspector from "node:inspector";

const session = new inspector.Session();
session.connect();

function post(method, params) {
  let answer;
  let failure;
  session.post(method, params, (error, result) => {
    failure = error;
    answer = result;
  });
  if (failure) throw new Error(`${method}: ${failure.message}`);
  return answer;
}

post("Runtime.enable", {});

/** The debugger's handle on a value. */
function handleOf(value) {
  globalThis.__apicityGiven = value;
  const { result } = post("Runtime.evaluate", {
    expression: "globalThis.__apicityGiven",
  });
  delete globalThis.__apicityGiven;
  return result;
}

/** The value itself, from the debugger's handle on it. */
function valueOf(handle) {
  if (handle.objectId === undefined) {
    if (handle.type === "undefined") return undefined;
    if (handle.unserializableValue !== undefined) {
      return Number(handle.unserializableValue);
    }
    return handle.value ?? null;
  }
  post("Runtime.callFunctionOn", {
    objectId: handle.objectId,
    functionDeclaration: "function () { globalThis.__apicityTaken = this; }",
  });
  const value = globalThis.__apicityTaken;
  delete globalThis.__apicityTaken;
  return value;
}

function propertiesOf(handle) {
  return post("Runtime.getProperties", {
    objectId: handle.objectId,
    ownProperties: true,
  });
}

/**
 * Every variable in reach of `fn` by name, the nearest scope's first: a
 * function that gives its value. The global object's are left out.
 */
export function variablesOf(fn) {
  const { internalProperties } = propertiesOf(handleOf(fn));
  const scopes = internalProperties.find(({ name }) => name === "[[Scopes]]");
  const found = new Map();
  for (const { name, value: scope } of propertiesOf(scopes.value).result) {
    if (!/^\d+$/.test(name) || scope.description === "Global") continue;
    for (const entry of propertiesOf(scope).result) {
      if (found.has(entry.name) || !entry.value) continue;
      found.set(entry.name, () => valueOf(entry.value));
    }
  }
  return found;
}

/** What `visibleFrom` throws for a name the function does not see. */
export class NotInReach extends Error {}

/** The variables in reach of `fn` as an object. One it has not is an error. */
export function visibleFrom(fn) {
  const variables = variablesOf(fn);
  const get = (_, name) => {
    if (!variables.has(name)) throw new NotInReach(String(name));
    return variables.get(name)();
  };
  return new Proxy({}, { get });
}
