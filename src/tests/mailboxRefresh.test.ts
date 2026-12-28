import { expect, it, vi } from "vitest";
import { createMailboxRefresh, syncMailbox } from "../lib/useTripMailbox";

const owner = "google:test";
const connected = { connected: true, lastSync: Date.now(), orders: [] };
const prepare = (request: typeof fetch) => {
  const controller = new AbortController();
  const publish = vi.fn();
  return { controller, publish, run: createMailboxRefresh(owner, controller.signal, publish, request) };
};

it("respects the polling interval but waits for an explicit Gmail sync even on a fresh tab", async () => {
  const request = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => Response.json(connected));
  const { run } = prepare(request);
  await run();
  expect(request).toHaveBeenCalledTimes(1);
  await run(true);
  expect(request).toHaveBeenCalledTimes(3);
  expect(request.mock.calls[2][0]).toBe("/api/auth/gmail/sync");
  for (const [,init] of request.mock.calls) expect(init?.headers).toMatchObject({"X-Wayline-Owner":owner});
});

it("coalesces a manual refresh during a pending status check and ignores a late response after changing users", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const request = vi.fn(async () => { await gate; return Response.json(connected); });
  const { run, controller, publish } = prepare(request);
  const first = run();
  const second = run(true);
  release();
  await Promise.all([first,second]);
  expect(request).toHaveBeenCalledTimes(3);
  publish.mockClear();
  const late = run(true);
  controller.abort();
  await late;
  expect(publish).not.toHaveBeenCalled();
});

it("distinguishes disabled, offline and expired sessions from an empty inbox", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({enabled:false,connected:false}))
    .mockResolvedValueOnce(Response.json(connected))
    .mockResolvedValueOnce(new Response(null,{status:503}))
    .mockResolvedValueOnce(new Response(null,{status:401}));
  const { run, publish } = prepare(request);
  await run(true);
  expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({enabled:false}));
  await run();
  await run();
  expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({connected:true,uncertain:true}));
  await run();
  expect(publish).toHaveBeenLastCalledWith(expect.objectContaining({connected:false,orders:[]}));
});

it("automatically reads new grants, but never triggers sample-only or revoked connections", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce(Response.json({...connected,lastSync:null}))
    .mockResolvedValueOnce(Response.json(connected))
    .mockResolvedValueOnce(Response.json({...connected,singleSample:true}))
    .mockResolvedValueOnce(Response.json({...connected,needsReconnect:true}));
  const { run } = prepare(request);
  await run();
  await run(true);
  await run(true);
  expect(request.mock.calls.map(([path]) => path.split("/").pop())).toEqual(["status","sync","status","status"]);
});

it("shares in-flight Gmail sync within one owner only and allows retries after completion", async () => {
  const request = vi.fn(async () => Response.json(connected));
  const panel = new AbortController();
  const abandoned = syncMailbox(owner, panel.signal, request);
  const workspace = syncMailbox(owner, undefined, request);
  const other = syncMailbox("google:other", undefined, request);
  panel.abort();
  await expect(abandoned).rejects.toMatchObject({ name:"AbortError" });
  expect(await (await workspace).json()).toEqual(connected);
  expect(await (await other).json()).toEqual(connected);
  expect(request).toHaveBeenCalledTimes(2);
  await syncMailbox(owner, undefined, request);
  expect(request).toHaveBeenCalledTimes(3);
});
