import { copyFile, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";

const root = new URL("../dist-public/", import.meta.url);
const allowed = /^(?:index\.html|favicon\.svg|assets\/[\w.-]+\.(?:js|css|png|jpg|svg|webp|woff2)|geo\/[\w./-]+\.json)$/i;
const forbidden = /tile\.openstreetmap\.org|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|GOCSPX-[\w-]{8,}|(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{18,}|sk-[0-9a-f]{32,}/i;

async function check(directory, prefix = "") {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const name = prefix + entry.name;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) { await check(path, name + "/"); continue; }
    if (!entry.isFile() || !allowed.test(name) || /spatialshowcase/i.test(name)) throw new Error("Unexpected public artifact: " + name);
    if (forbidden.test(await readFile(path, "utf8"))) throw new Error("Credential-shaped content in " + name);
  }
}
await copyFile(new URL("../public/favicon.svg", import.meta.url), new URL("favicon.svg", root));
await check(root.pathname);

const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {cwd:new URL("../", import.meta.url),encoding:"utf8"}).trim();
if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error("Invalid Git revision");
const index = new URL("index.html", root);
const html = await readFile(index, "utf8");
await writeFile(index, html.replace("</head>", `<meta name="wayline-revision" content="${revision}"></head>`));

await writeFile(new URL("404.html", root), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面未找到 · Wayline</title><p>页面未找到。<a href="/">返回 Wayline 公开演示</a></p></html>');
const amapVectorTileOrigins = [1, 2, 3, 4, 5].map(shard => `https://jsapi-data${shard}.amap.com`).join(" ");
const csp = `default-src 'none'; script-src 'self' https://webapi.amap.com https://a.amap.com https://jsapi-service.amap.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.amap.com https://*.is.autonavi.com; font-src 'self' data: https://webapi.amap.com https://a.amap.com; connect-src 'self' https://webapi.amap.com https://vdata.amap.com https://jsapi.amap.com https://custyle.amap.com ${amapVectorTileOrigins} https://*.is.autonavi.com; worker-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'`;
await mkdir(new URL("exhibit/", root));
await copyFile(new URL("index.html", root), new URL("exhibit/index.html", root));

await writeFile(new URL("_headers", root), `/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none';
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=()
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex

https://wayline-preview.pages.dev/exhibit/
  ! Content-Security-Policy
  Content-Security-Policy: ${csp}; frame-ancestors https://francis-site.pages.dev;

https://maps-check.wayline-preview.pages.dev/exhibit/
  ! Content-Security-Policy
  Content-Security-Policy: ${csp}; frame-ancestors https://wayline-exhibit-check.francis-site.pages.dev;
`);
