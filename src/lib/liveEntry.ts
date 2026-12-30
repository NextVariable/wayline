// Google sign-in returns to /, and Calendar and Gmail return with their own query.
// Keep the preferred view in this tab only. Never persist a session or an owner here.
export function liveEntry(
  url: URL,
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem">,
) {
  if (url.pathname !== "/") return false;
  const route = url.searchParams.get("route");
  const explicit = route === "r3" || route === "personal";
  try {
    if (explicit) storage?.setItem("wayline.live.entry", "r3");
    else if (route) storage?.removeItem("wayline.live.entry");
    return (
      explicit || (!route && storage?.getItem("wayline.live.entry") === "r3")
    );
  } catch {
    return explicit;
  }
}
