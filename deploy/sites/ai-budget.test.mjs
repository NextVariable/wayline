import {strict as assert} from "node:assert";
import {randomBytes} from "node:crypto";

// Test the actual bundled Worker, using only the synthetic accounts in test.mjs.
export default async function testBudget({call,env}){
  const previous={...env},originalFetch=globalThis.fetch,originalNow=Date.now;
  const status=async()=> (await call("/api/ai/status")).json();
  const owners={};
  for(const user of ["a","b"])
    owners[user]="google:"+(await (await call("/api/auth/me",user)).json()).account.id;
  const ask=(user="a",content="整理出差清单")=>call("/api/ai/copilot",user,"POST",{
    owner:owners[user],messages:[{role:"user",content}],context:{}
  });
  try{
    const beforeMidnight=Date.parse("2030-03-08T23:59:59+08:00");
    Date.now=()=>beforeMidnight;
    Object.assign(env,{DEEPSEEK_API_KEY:randomBytes(24).toString("hex"),DEEPSEEK_MODEL:"deepseek-flash",
      AI_DAILY_BUDGET_USD:"5",AI_DAILY_CALL_LIMIT:"4",AI_BUDGET_ACKNOWLEDGED:"1",AI_DISABLED:"1"});
    let calls=0,mode="success",unblock;
    const wait=new Promise(resolve=>{unblock=resolve});
    globalThis.fetch=async(url)=>{
      assert.equal(url,"https://api.deepseek.com/chat/completions");
      calls++;
      if(mode==="failure")throw new Error("offline");
      if(mode==="pending")await wait;
      return Response.json({
        model:"deepseek-flash",choices:[{message:{content:JSON.stringify({message:"模拟回答"})}}],
        ...(mode==="no_usage"?{}:{usage:{prompt_tokens:1000,completion_tokens:500,total_tokens:1500}})
      });
    };
    assert.equal((await status()).enabled,false);
    assert.equal((await (await ask()).json()).code,"ai_disabled");
    const local=await (await ask("a","今天的安排")).json();
    assert(local.ok&&!local.usage&&!local.model);
    assert.equal(calls,0);
    delete env.AI_DISABLED;
    assert.equal((await status()).budget.dailyUsd,1);
    env.AI_DAILY_BUDGET_USD="0.005";
    assert.equal((await (await ask()).json()).code,"budget_exceeded");
    assert.equal(calls,0);
    env.AI_DAILY_BUDGET_USD="1";
    mode="pending";
    const pair=[ask(),ask("b")];
    try {
      const blocked=await Promise.race(pair);
      assert.equal(blocked.status,429);
      assert.equal((await blocked.clone().json()).code,"model_busy");
      const during=await status();
      assert.equal(during.budget.calls.used,1);
      assert.equal(during.budget.spentUsd,0.006058);
    } finally {unblock()}
    const results=await Promise.all(pair);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);
    assert.equal(calls,1);
    assert.equal((await status()).budget.spentUsd,0.0009);
    mode="failure";
    assert.equal((await (await ask()).json()).code,"network_error");
    mode="no_usage";
    assert.equal((await ask("b")).status,200);
    assert.equal((await status()).budget.spentUsd,0.013016);
    mode="success";
    assert.equal((await ask()).status,200);
    assert.equal((await (await ask("b")).json()).code,"daily_limit");
    assert.equal((await status()).budget.calls.used,4);
    assert.equal(calls,4);
    Date.now=()=>beforeMidnight+2000;
    const tomorrow=await status();
    assert.equal(tomorrow.budget.calls.used,0);
    assert.equal(tomorrow.budget.spentUsd,0);
    env.AI_TASK_TOKEN_LIMIT="100";
    assert.equal((await ask()).status,503);
    assert.equal((await status()).budget.spentUsd,0);
    assert.equal(calls,4);
    console.log("Pass: isolated model disable, local replies, shared cap, concurrency, error and missing usage");
  }finally{
    globalThis.fetch=originalFetch;
    Date.now=originalNow;
    for(const key of Object.keys(env))if(!(key in previous))delete env[key];
    Object.assign(env,previous);
  }
}
