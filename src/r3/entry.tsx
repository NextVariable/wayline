// Static exports cannot authenticate. Do not serve a sample trip as a personal workspace.
const root = document.getElementById("root");
if (root) {
  const p = document.createElement("p");
  p.textContent = "个人行程需要本机 Wayline 服务。请从 Mac 启动器打开 R3。";
  root.replaceChildren(p);
}
