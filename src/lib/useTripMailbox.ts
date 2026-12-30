import { useEffect, useRef, useState } from "react";
import type { BookingChange, GmailBooking, RailOrder } from "./businessOrders";

export interface Mailbox { enabled?:boolean; connected: boolean; lastSync: number | null; orders: RailOrder[]; bookings?: GmailBooking[]; singleSample?: boolean; changes?: BookingChange[]; partial?: boolean; uncertain?: boolean; needsReconnect?: boolean }

type Refresh = (force?: boolean) => Promise<void>;
const empty = (): Mailbox => ({ connected:false, lastSync:null, orders:[] });

// The source panel and workspace both mount after OAuth. Share only concurrent
// syncs for one owner. Closing one view must not cancel the other view's refresh.
const syncing = new Map<string, Promise<Response>>();
export async function syncMailbox(owner: string, signal?: AbortSignal, request = fetch): Promise<Response> {
  signal?.throwIfAborted();
  let task = syncing.get(owner);
  if (!task) {
    task = request("/api/auth/gmail/sync", {
      cache:"no-store", method:"POST", body:"{}",
      headers:{"X-Wayline-Owner":owner,"Content-Type":"application/json"},
    }).finally(() => syncing.delete(owner));
    syncing.set(owner, task);
  }
  const response = await task;
  signal?.throwIfAborted();
  return response.clone();
}

// Keep the background timer and the explicit refresh button on the same queue.
// A manual refresh during a status check must still fetch fresh orders.
export function createMailboxRefresh(owner: string, signal: AbortSignal, publish: (mailbox: Mailbox) => void, request = fetch): Refresh {
  let cached: Mailbox | undefined;
  let pending: Promise<void> | undefined;
  let rerun = false, forced = false;
  const read = async (action: "status" | "sync"): Promise<Mailbox> => {
    const response = action === "sync"
      ? await syncMailbox(owner, signal, request)
      : await request("/api/auth/gmail/status", {cache:"no-store", signal, headers:{"X-Wayline-Owner":owner}});
    if (response.status === 401) {
      if (action === "status") return { ...empty(), uncertain:true };
      // A sync can fail either because Google revoked access or the Site session changed.
      // Re-check status in both cases instead of returning the former user's orders.
      const status = await read("status");
      return { ...status, uncertain:true };
    }
    if (!response.ok) throw new Error("Gmail 暂时无法同步");
    return { ...empty(), ...await response.json() };
  };
  const update = (mailbox: Mailbox) => {
    if (signal.aborted) return;
    cached = mailbox;
    publish(mailbox);
  };
  const run = async () => {
    do {
      rerun = false;
      const force = forced;
      forced = false;
      try {
        const status = await read("status");
        if (signal.aborted) return;
        if (rerun) { forced ||= force; continue; }
        update(status);
        if (status.connected && !status.singleSample && !status.needsReconnect &&
          (force || !status.lastSync || Date.now() - status.lastSync >= 15 * 60_000)) {
          const fresh = await read("sync");
          if (!rerun) update(fresh);
        }
      } catch {
        update({ ...(cached ?? empty()), uncertain:true });
      }
    } while (rerun && !signal.aborted);
  };
  return (force = false) => {
    if (signal.aborted) return Promise.resolve();
    forced ||= force;
    if (pending) { rerun = true; return pending; }
    pending = run().finally(() => { pending = undefined; });
    return pending;
  };
}

export function useTripMailbox(owner?: string) {
  const [view, setView] = useState<{ owner: string; mailbox: Mailbox }>();
  const manual = useRef<{ owner: string; run: Refresh } | null>(null);
  useEffect(() => {
    if (!owner) { setView(undefined); return; }
    const controller = new AbortController();
    const run = createMailboxRefresh(owner, controller.signal, mailbox => setView({owner, mailbox}));
    manual.current = {owner, run};
    const refresh = () => { if (document.visibilityState !== "hidden") void run(); };
    refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("wayline:gmail-change", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      manual.current = null;
      window.clearInterval(timer);
      window.removeEventListener("wayline:gmail-change", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [owner]);
  return {
    status: view && view.owner === owner ? view.mailbox : undefined,
    refresh: () => manual.current && manual.current.owner === owner ? manual.current.run(true) : Promise.resolve(),
  };
}
