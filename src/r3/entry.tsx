import {createRoot} from 'react-dom/client';
import Workspace from './Workspace';
createRoot(document.getElementById('root')!).render(<Workspace/>);

// Only the product's isolated public entry participates in the portfolio handshake.
if (window.parent !== window && location.pathname === "/exhibit/") {
  const portal = "https://francis-site.pages.dev";
  window.addEventListener("message", event => {
    if (event.source !== window.parent || event.origin !== portal) return;
    if (event.data?.type === "wayline-resize") window.dispatchEvent(new Event("resize"));
  });
  window.addEventListener("pointerdown", () => {
    window.parent.postMessage({type:"wayline-interact"}, portal);
  }, true);
}
