/**
 * A read the wire refused is tried again (ADR 0254).
 *
 * Three failures say nothing about the host's own answer: the connection was refused, it dropped
 * mid-flight, or the radio was changing under it. The host answering with an error status is not one
 * of them — that answer is in hand, and `HermesError` carries its status. A page that went away is
 * not one either: its signal has already aborted, and a retry would outlive the reason it was sent.
 *
 * Only a read is tried again. A send that died on the wire may have reached the host, and sending it
 * twice is worse than reporting it not sent.
 */
import assert from "node:assert/strict";
import test from "node:test";

import { WIRE_RETRY_MS, withWireRetries } from "../src/lib/retry.ts";

/** What a `fetch` that could not open a connection rejects with, in a browser and in node's fetch. */
const refused = () => new TypeError("Failed to fetch");
/** What a read that ran out its own budget rejects with (`AbortSignal.timeout`). */
const timedOut = () => new DOMException("The operation timed out.", "TimeoutError");

/** A `run` that fails `times` times with `failure`, then answers; and what the retries waited. */
function failing(times, failure = refused) {
  const waits = [];
  let calls = 0;
  const run = async () => {
    calls += 1;
    if (calls <= times) throw failure();
    return calls;
  };
  return { run, waits, calls: () => calls, sleep: async (ms) => void waits.push(ms) };
}

test("a read the wire refused is tried again at 2, 4 and 6 seconds", async () => {
  const host = failing(3);
  const answered = await withWireRetries(host.run, { method: "GET" }, { sleep: host.sleep });
  assert.equal(answered, 4, "the fourth attempt is the one that answered");
  assert.deepEqual(host.waits, [2_000, 4_000, 6_000], "each retry waits a little longer");
  assert.deepEqual(WIRE_RETRY_MS, [2_000, 4_000, 6_000], "and the rule is these three waits");
  assert.ok(
    WIRE_RETRY_MS.reduce((sum, ms) => sum + ms, 0) <= 10_000 + 2_000,
    "three retries inside a dozen seconds, as asked",
  );
});

test("a read that answers at once is not waited on", async () => {
  const host = failing(0);
  assert.equal(await withWireRetries(host.run, {}, { sleep: host.sleep }), 1);
  assert.deepEqual(host.waits, [], "nothing to wait for");
});

test("a read that keeps failing gives up after the third retry, with the wire's own failure", async () => {
  const host = failing(Number.POSITIVE_INFINITY);
  await assert.rejects(
    withWireRetries(host.run, {}, { sleep: host.sleep }),
    /Failed to fetch/,
    "the failure the wire gave is the one the caller sees",
  );
  assert.equal(host.calls(), 4, "one ask and three retries, and no more");
  assert.deepEqual(host.waits, [2_000, 4_000, 6_000]);
});

test("a read that ran out its own budget is not a refused read", async () => {
  const host = failing(Number.POSITIVE_INFINITY, timedOut);
  await assert.rejects(withWireRetries(host.run, {}, { sleep: host.sleep }), /timed out/);
  assert.equal(host.calls(), 1, "a host that said nothing in its budget is not asked four times");
  assert.deepEqual(host.waits, []);
});

test("a read the page itself aborted is left alone", async () => {
  const host = failing(Number.POSITIVE_INFINITY, () => new DOMException("Aborted", "AbortError"));
  await assert.rejects(withWireRetries(host.run, {}, { sleep: host.sleep }), /Aborted/);
  assert.equal(host.calls(), 1);
});

test("a send is never tried again: it may have landed", async () => {
  const host = failing(Number.POSITIVE_INFINITY);
  await assert.rejects(withWireRetries(host.run, { method: "POST" }, { sleep: host.sleep }));
  assert.equal(host.calls(), 1, "one ask, and the caller reports it not sent");
  assert.deepEqual(host.waits, []);
});

test("a read whose signal aborted while it waited is not asked again", async () => {
  const host = failing(Number.POSITIVE_INFINITY);
  const control = new AbortController();
  const sleep = async (ms) => {
    host.waits.push(ms);
    control.abort();
  };
  await assert.rejects(
    withWireRetries(host.run, { signal: control.signal }, { sleep }),
    /Failed to fetch/,
  );
  assert.equal(host.calls(), 1, "the retry the wait would have made is dropped");
});