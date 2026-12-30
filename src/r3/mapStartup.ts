// The gallery preloads the exhibit at 0 x 0, even while document.hidden is false.
export function watchMapStage(host:HTMLElement, timeout:()=>void) {
  let timer:number|undefined, running=false, disposed=false;
  let start:(()=>void)|undefined;
  const visible=()=>!document.hidden && host.clientWidth>0 && host.clientHeight>0;
  function sync(){
    if(disposed)return;
    if(!visible()){
      clearTimeout(timer);
      running=false;
      return;
    }
    if(start){
      const launch=start;
      start=undefined;
      launch();
    }
    if(!running&&!disposed){
      running=true;
      timer=window.setTimeout(()=>{
        if(!disposed && visible()) timeout();
        else running=false;
      },32000);
    }
  }
  const observer=new ResizeObserver(sync);
  observer.observe(host);
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('resize',sync);
  return {
    next(launch?:()=>void){
      clearTimeout(timer);
      running=false;
      start=launch;
      sync();
    },
    stop(){
      disposed=true;
      start=undefined;
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange',sync);
      window.removeEventListener('resize',sync);
    }
  };
}

// AMap's loader remembers a rejected request. Reset only after rejection,
// never while a delayed script still owns its global callback.
export function sharedSdk<T>(load:()=>Promise<T>,reset:()=>void){
  let pending:Promise<T>|undefined;
  return ()=>pending??=load().catch((error:unknown)=>{
    pending=undefined;
    reset();
    throw error;
  });
}
