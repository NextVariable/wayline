import { SurfaceHeading } from "../experience/Controls";
import { userFacingError } from "../lib/userFacingError";
import { Check, FolderOpen, LogOut } from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useState, useRef, useEffect } from "react";
import { createUser, guestUser, type AppUser } from "../lib/userStorage";
import { isSchedule } from "../lib/placeIdentity";
import type { Place } from "../types/place";
import type { AccountState } from "../lib/account";
import type { SyncState } from "../lib/workspaceSync";

const SYNC_LABEL: Record<SyncState, string> = { off: "", syncing: "同步中", idle: "已同步", offline: "未同步（离线）", conflict: "同步暂停 · 本机修改已保留" };
import { createWorkspaceBackup, parseWorkspaceBackup, restoreWorkspaceRecords, type WorkspaceBackup } from "../lib/workspaceBackup";
import { openFootprintStore } from "../lib/footprintStore";
import type { FootprintData } from "../lib/footprints";
import { useToast } from "./Toast";
import { usePanelFocus } from "../lib/usePanelFocus";
import { deleteTrashEntry, emptyTrash, readTrash, restoreFromTrash, type TrashEntry } from "../lib/deletion";

export function AuthPanel({
  view = "combined", preferences, settings,
  user,
  onLogin,
  open,
  onClose,
  getFootprints,
  accountStatus,
  accountEmail,
  syncState,
  onUseCloudVersion,
  onSignIn,
  onSignOut,
  onReturnToAccount,
  onDemo,
  onRestoreTrash,
  onDeleteAccount,
}: {
  view?: "account" | "backup" | "preferences" | "settings" | "combined";
  settings?: ReactNode;
  preferences?: ReactNode;
  accountStatus: AccountState["status"];
  accountEmail?: string;
  syncState: SyncState;
  onUseCloudVersion?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onReturnToAccount?: () => void;
  onDemo?: () => void;
  onRestoreTrash?: (place: TrashEntry["place"]) => void;
  onDeleteAccount?: () => Promise<void>;
  user: AppUser;
  onLogin: (user: AppUser) => boolean | void;
  open: boolean;
  onClose: () => void;
  getFootprints: () => Promise<FootprintData>;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<WorkspaceBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const [restoreError, setRestoreError] = useState("");
  const [trash, setTrash] = useState<TrashEntry[]>(() => readTrash(user.id));
  const demoSpace = user.id.startsWith("demo:");
  const { addToast } = useToast();
  useEffect(() => { if (open) setTrash(readTrash(user.id)); }, [open, user.id]);
  
  const ref = usePanelFocus(open);
  const spaces = useMemo(() => {
    if (!open) return [];
    const entries: AppUser[] = [guestUser, user];
    try {
      for (const key of Object.keys(localStorage)) {
        if (!key.startsWith("whatto.userPlaces.")) continue;
        const id = key.slice("whatto.userPlaces.".length);
        const split = id.indexOf(":");
        if (split < 0) continue;
        const method = id.slice(0, split) as AppUser["method"];
        if (!["local", "phone", "wechat", "email"].includes(method)) continue;
        entries.push({ id, method, label: id.slice(split + 1) });
      }
    } catch {
      /* The current space remains available when storage is blocked. */
    }
    return entries.filter(
      (item, i) => entries.findIndex((other) => other.id === item.id) === i,
    );
  }, [open, user]);
  
  if (!open) return null;
  const backupPlaces = (pending?.records["whatto.userPlaces."] as Place[] | undefined) ?? [];
  const backupSchedules = backupPlaces.filter(isSchedule).length;
  const backupCalendar = (pending?.records["whatto.calendarEvents."] as unknown[] | undefined)?.length ?? 0;
  const title = view === "settings" ? "设置" : view === "backup" ? "数据与备份" : view === "preferences" ? "出行偏好" : view === "account" ? "账号与空间" : "资料与备份";
  const showAccount = view === "account" || view === "combined";
  const showBackup = view === "backup" || view === "combined";
  return (
    <section
      ref={ref}
      className="account-panel workspace-panel"
      aria-label={title}
    >
      <SurfaceHeading title={title} back={{label:`关闭${title}`, action:onClose}} />
      {settings}
      {view === "preferences" && <div className="account-section"><p className="field-help">常驻城市用于识别外地日程并归组出差。</p>{preferences}</div>}
      {showAccount && <><div className="account-section" aria-label="账号">
        {accountStatus === "signed-in" ? <>
          <div className="account-identity"><strong>{accountEmail}</strong>{user.method === "google"
            ? SYNC_LABEL[syncState] && <small role="status">{SYNC_LABEL[syncState]}</small>
            : <small>当前查看本机空间 · {user.method === "guest" ? "默认空间" : user.label}</small>}</div>
          {user.method !== "google" && onReturnToAccount && <button type="button" className="text-action" onClick={onReturnToAccount}>返回账号空间</button>}
          <button type="button" className="text-action account-sign-out" onClick={onSignOut}><LogOut size={15} />退出</button>
 </> : accountStatus === "loading" ? <p className="field-help" role="status">正在确认登录…</p> : <>
          <button type="button" className="primary-action" disabled={accountStatus === "unavailable"} onClick={onSignIn}>{accountStatus === "unavailable" ? "登录暂不可用" : "用 Google 登录"}</button>
          {onDemo && !demoSpace && <button type="button" className="secondary-action" onClick={() => { onDemo(); onClose(); }}>体验演示工作区</button>}
          <p className="field-help">{demoSpace ? "当前查看示例行程。登录不会把示例写入你的账号。" : "登录后可跨设备恢复资料，并在日历来源中连接 Google 日历。无需登录即可试用示例安排。"}</p>
        </>}
      </div>
      {user.method === "google" && syncState === "conflict" && onUseCloudVersion &&
        <p className="field-help">云端有更新。导出本机资料后，可
          <button type="button" className="text-action" onClick={() => {
            if (window.confirm("用云端版本替换本机修改？需要保留的内容请先导出。")) onUseCloudVersion();
          }}>使用云端版本</button>。
        </p>}
      {accountStatus === "signed-in" && onDeleteAccount && <details className="workspace-backup account-danger">
        <summary>永久删除账号</summary>
        <p className="field-help">会立即停止外部同步，并删除在线工作区、已同步订单、连接凭证和登录会话，本机该账号的资料也会移除。备份文件不受影响。此操作不可恢复。</p>
        <button type="button" className="secondary-action" disabled={busy} onClick={async () => {
          const typed = window.prompt('永久删除账号不可恢复。请输入 DELETE 确认：');
          if (typed !== "DELETE") return;
          setBusy(true);
          try { await onDeleteAccount(); addToast("账号与在线数据已删除", "success"); }
          catch (error) { addToast(userFacingError(error, "账号删除未完成，请重试"), "error"); }
          finally { setBusy(false); }
        }}>永久删除此账号</button>
      </details>}
      {(user.method === "google" || spaces.some(space => space.method !== "google" && space.id !== "guest")) && <div className="space-list" aria-label="本机空间">
        {spaces.filter(space => space.method !== "google").map((space) => (
          <button
            key={space.id}
            aria-pressed={space.id === user.id}
            onClick={() => {
              if (space.id === user.id || onLogin(space) !== false) onClose();
            }}
          >
            <FolderOpen size={17} />
            <span>{space.id === "guest" ? "本机默认空间" : space.label}</span>
            {space.id === user.id && (
              <>
                <Check size={15} />
              </>
            )}
          </button>
        ))}
      </div>}
      </>}
      {showBackup && <><details className="workspace-backup" open={view === "backup" || undefined}>
        <summary>备份与迁移</summary>
        <p className="field-help">可将已存地点和日程带到其他浏览器。恢复时创建独立空间。{demoSpace ? " 示例安排无法导出。" : ""}</p>
        <div className="backup-actions">
          <button className="secondary-action" disabled={busy || demoSpace} onClick={async () => {
            setBusy(true);
            try {
              const text = createWorkspaceBackup(user, await getFootprints());
              const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
              const a = document.createElement("a"); a.href = url; a.download = "wayline-workspace-" + new Date().toISOString().slice(0, 10) + ".json"; a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            } catch { addToast("备份未能生成，请重试", "error"); } finally { setBusy(false); }
          }}>导出全部资料</button>
          <button className="secondary-action" disabled={busy} onClick={() => fileRef.current?.click()}>恢复备份</button>
        </div>
        <input hidden type="file" accept="application/json,.json" ref={fileRef} aria-label="选择空间备份" onChange={async e => {
          const file = e.target.files?.[0]; e.target.value = ""; if (!file) return;
          setRestoreError("");
          setPending(null);
          try { if (file.size > 30_000_000) throw new Error("备份超过30MB"); setPending(parseWorkspaceBackup(await file.text())); }
          catch (error) { setRestoreError(userFacingError(error, "备份无法读取，请选择从本产品导出的 JSON 备份。")); }
        }} />
        {restoreError && <p className="inline-error" role="alert">{restoreError}</p>}
        {pending && <div className="backup-preview" role="status">
          <p>恢复「{pending.name === "游客" ? "默认空间" : pending.name}」：{backupPlaces.length - backupSchedules} 个地点，{backupSchedules} 条手动安排，{backupCalendar} 条日历事件，{pending.footprints.tracks.length} 条轨迹，{pending.footprints.visits.length} 次到访。</p>
          <div className="backup-actions"><button className="primary-action" disabled={busy} onClick={async () => {
            setBusy(true); let rollback: (() => void) | undefined;
            const restored = createUser("local", (pending.name === "游客" ? "默认空间" : pending.name) + " 恢复 " + crypto.randomUUID().slice(0, 8));
            try {
              rollback = restoreWorkspaceRecords(pending, restored.id);
              const store = await openFootprintStore(restored.id);
              try { await store.importData(pending.footprints); } finally { store.close(); }
              if (onLogin(restored) === false) throw new Error("暂时无法切换空间，请重试。原空间未改变。");
              setPending(null); onClose(); addToast("已恢复到独立空间", "success");
            } catch { rollback?.(); addToast("恢复失败，当前空间未改变，请重试", "error"); } finally { setBusy(false); }
          }}>恢复到新空间</button><button className="secondary-action" disabled={busy} onClick={() => setPending(null)}>取消</button></div>
        </div>}
      </details>
      {!!trash.length && <details className="workspace-backup">
        <summary>最近删除（{trash.length}）</summary>
        <p className="field-help">删除的地点与日程保留 30 天，期间不会出现在活动视图和路线中。到期后自动清除。</p>
        <ul className="trash-list">{trash.map(entry => <li key={entry.place.id}>
          <span><strong>{entry.place.name}</strong><small>删除于 {new Date(entry.deletedAt).toLocaleDateString("zh-CN")} · 保留至 {new Date(entry.purgeAt).toLocaleDateString("zh-CN")}</small></span>
          <span>
            <button type="button" className="text-action" onClick={() => {
              const place = restoreFromTrash(user.id, entry.place.id);
              if (!place) return;
              onRestoreTrash?.(place);
              setTrash(readTrash(user.id));
            }}>恢复</button>
            <button type="button" className="text-action" onClick={() => {
              if (!window.confirm("永久删除后无法恢复，确定继续？")) return;
              deleteTrashEntry(user.id, entry.place.id);
              setTrash(readTrash(user.id));
            }}>永久删除</button>
          </span>
        </li>)}</ul>
        <div className="backup-actions"><button type="button" className="secondary-action" onClick={() => {
          if (!window.confirm("清空最近删除？清空后无法恢复。")) return;
          emptyTrash(user.id); setTrash([]);
        }}>清空最近删除</button></div>
      </details>}
      {accountStatus !== "signed-in" && <p className="field-help storage-note">资料保存在此浏览器，换设备前请导出备份。</p>}</>}
    </section>
  );
}
