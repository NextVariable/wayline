import { useEffect, useRef } from "react";

/** Browser history contains only opaque numbers. View state never leaves this tab. */
export function useWorkspaceBack<T>(owner:string, view:string, snapshot:T, restore:(state:T)=>void, enabled=true) {
  const current = useRef({snapshot,restore});
  current.current = {snapshot,restore};
  const stack = useRef<{owner:string; nonce:string; index:number; entries:{view:string; state:T}[]} | null>(null);
  useEffect(() => {
    if(!enabled)return;
    const state = {owner,nonce:crypto.randomUUID(),index:0,entries:[{view,state:current.current.snapshot}]};
    stack.current = state;
    const mark = (index:number) => ({...history.state,waylineView:{nonce:state.nonce,index}});
    history.replaceState(mark(0),"");
    function back(event:PopStateEvent) {
      const mark = event.state?.waylineView;
      if (mark?.nonce !== state.nonce || !state.entries[mark.index]) return;
      state.index = mark.index;
      current.current.restore(state.entries[state.index].state);
    }
    window.addEventListener("popstate",back);
    return () => {window.removeEventListener("popstate",back);stack.current=null;};
    // A different owner starts a separate in-memory navigation history.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[owner,enabled]);
  useEffect(() => {
    const state = stack.current;
    if (!state || state.owner !== owner) return;
    if (state.entries[state.index].view === view) {
      state.entries[state.index].state = snapshot;
      return;
    }
    // Explicit workspace navigation must not start an asynchronous browser traversal.
    // A quick follow-up action can otherwise be replaced by a pending popstate.
    state.entries.splice(state.index+1,Infinity,{view,state:snapshot});
    state.index++;
    history.pushState({...history.state,waylineView:{nonce:state.nonce,index:state.index}},"");
  },[owner,view,snapshot]);
}
