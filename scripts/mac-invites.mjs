import { join } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { openCalendarVault } from "../server/calendar-vault.mjs";
import { parseEmails } from "../server/invitations.mjs";

function ask(prompt, value) {
  const result = spawnSync(
    "/usr/bin/osascript",
    [
      "-e",
      `on run argv
    return text returned of (display dialog (item 1 of argv) default answer (item 2 of argv) with title "Wayline · 本机访问" buttons {"取消", "确认"} default button "确认" cancel button "取消")
  end run`,
      prompt,
      value,
    ],
    { encoding: "utf8" },
  );
  if (result.status !== 0) throw new Error("未确认，未更改邀请名单。");
  return result.stdout.trim();
}

// Only the person operating the Mac can edit the list. No web admin endpoint.
export async function localInvites({
  edit = false,
  suggestion = "",
  directory = join(
    homedir(),
    "Library/Application Support/Wayline/R3/invitations",
  ),
  dialog = ask,
} = {}) {
  const store = await openCalendarVault(directory);
  const current = store.data.access;
  if (current && (!Array.isArray(current.emails) || !current.emails.length))
    throw new Error("本机邀请设置异常，未启动。");
  if (current && !edit) return parseEmails(current.emails.join(","));
  const owner = current
    ? parseEmails(current.emails[0])[0]
    : parseEmails(
        dialog(
          "首次使用，请确认你自己的 Google 登录邮箱。以后会自动记住。",
          suggestion,
        ),
      ).join(",");
  if (owner.includes(",")) throw new Error("请只填写一个主账号。");
  let emails = [owner];
  if (edit) {
    const input = dialog(
      "可使用这台 Mac 的其他 Google 邮箱（用逗号分隔）。留空仅保留主账号。重启 Wayline 后生效。",
      current?.emails.slice(1).join(", ") || "",
    );
    if (input.trim()) emails = parseEmails(owner + "," + input);
  }
  store.data.access = { emails };
  await store.save();
  return emails;
}
