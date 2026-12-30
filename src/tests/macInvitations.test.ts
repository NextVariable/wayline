import { expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
// @ts-expect-error Node ESM module tested directly.
import { invitePolicy, needsAccount } from "../../server/invitations.mjs";
// @ts-expect-error Node ESM module tested directly.
import { localInvites } from "../../scripts/mac-invites.mjs";

it("keeps Google login public but protects data, map and AI endpoints", () => {
  for (const path of [
    "/api/auth/me",
    "/api/auth/google/start",
    "/api/auth/google/callback",
  ])
    expect(needsAccount(path)).toBe(false);
  for (const path of [
    "/api/auth/gmail/status",
    "/api/calendar/google/connect",
    "/api/route",
    "/_AMapService/v4/map/styles",
    "/api/workspace",
    "/api/ai/copilot",
  ])
    expect(needsAccount(path)).toBe(true);
  for (const value of [undefined, "", "*", "*@example.org", "missing-address"])
    expect(() =>
      invitePolicy({ WAYLINE_LOCAL_MAC: "1", WAYLINE_INVITED_EMAILS: value }),
    ).toThrow();
});

it("remembers the owner locally and keeps them after an edit or cancellation", async () => {
  const directory = await mkdtemp(join(tmpdir(), "wayline-invite-"));
  try {
    const load = (result: string, edit = false) =>
      localInvites({ directory, edit, dialog: () => result });
    const owner = "a@example.org";
    expect(await load(owner)).toEqual([owner]);
    expect(await load("b@example.org")).toEqual([owner]);
    expect(await load("b@example.org，A@example.org", true)).toEqual([
      owner,
      "b@example.org",
    ]);
    await expect(
      localInvites({
        directory,
        edit: true,
        dialog: () => {
          throw Error("cancel");
        },
      }),
    ).rejects.toThrow();
    expect(await load("")).toEqual([owner, "b@example.org"]);
    expect(await load("", true)).toEqual([owner]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
