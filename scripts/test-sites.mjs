// Exercise the real Sites adapter in isolation. No site ID, network, or private workspace.
import { execFileSync } from "node:child_process";
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root=fileURLToPath(new URL("../",import.meta.url));
const stage=mkdtempSync(join(tmpdir(),"wayline-sites-"));
const upstream=join(stage,"upstream");
const allow=["tests/fixtures","src","server","shared","public","index.html","package.json","package-lock.json",
  "postcss.config.js","tailwind.config.ts","tsconfig.json","vite.config.ts","deploy/sites"];
const run=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,stdio:"inherit"});
try {
  const paths=execFileSync("git",["ls-files","-z","--",...allow],{cwd:root,encoding:"utf8"});
  for(const path of paths.split("\0").filter(Boolean)){
    if(path==="deploy/sites/.env.example")continue;
    if(/(^|\/)\.env($|\.)|\.(enc|key|pem)$/.test(path))throw Error("Private file in staging input");
    const file=join(root,path);
    if(!lstatSync(file).isFile())throw Error("Expected a regular file: "+path);
    const dest=path.startsWith("deploy/sites/")?join(stage,path.slice("deploy/sites/".length)):join(upstream,path);
    mkdirSync(dirname(dest),{recursive:true});
    copyFileSync(file,dest);
  }
  mkdirSync(join(stage,".openai"));
  writeFileSync(join(stage,".openai/hosting.json"),'{"r2":"BUCKET"}');
  symlinkSync(join(root,"node_modules"),join(upstream,"node_modules"),"junction");
  run(upstream,"git","apply","--whitespace=nowarn","../sites.patch");
  run(stage,"npm","run","build");
  run(stage,process.execPath,"test.mjs");
  run(stage,"python3","-B",join(root,"tests/hosted/sites-refresh.py"));
} finally {
  rmSync(stage,{recursive:true,force:true});
}
