import {createAiRoutes} from "../upstream/server/ai/routes.mjs";
import {createDeepSeekProvider} from "../upstream/server/ai/provider.mjs";
import {readAiConfig} from "../upstream/server/ai/config.mjs";
import {createProposalStore} from "../upstream/server/ai/proposals.mjs";
import {createAiBudget,createMemoryUsageStore} from "../upstream/server/ai/budget.mjs";
import {openVault} from "./storage.js";
export async function ai({env,accountFor,services,route,body,request,response,id}){
  const config=readAiConfig(env);
  if(config.enabled && (!Number.isSafeInteger(Number(env.AI_DAILY_CALL_LIMIT)) || Number(env.AI_DAILY_CALL_LIMIT)<1 || config.baseUrl!=="https://api.deepseek.com")){
    config.enabled=false;config.reason="budget_not_configured";
  }
  const ledger=await openVault(env,"usage");
  const store=createMemoryUsageStore(ledger.data.usage);
  const current=createAiBudget({config,sharedLimit:true,store});
  const budget={...current,async begin(args){
    const answer=current.begin(args);
    if(answer.allowed){
      const now=Date.now();
      if(ledger.data.reservedUntil>now)return {allowed:false,code:'busy',status:429,message:'另一个问题正在处理'};
      const recent=(ledger.data.recent||[]).filter(t=>now-t<60000);
      if(recent.length>=config.rateLimitPerMinute)return {allowed:false,code:'busy',status:429,message:'请稍后再试'};
      ledger.data.recent=[...recent,now];
      ledger.data.reservedUntil=now+Math.max(120000,config.timeoutMs+30000);
      ledger.data.usage=store.read();await ledger.save();
    }
    return answer;
  },async record(args){
    const cost=current.record(args);ledger.data.usage=store.read();ledger.data.reservedUntil=0;await ledger.save();return cost;
  }};
  const vault=route==='/api/ai/status'?null:await openVault(env,id+'/proposals');
  const pending=new Map(vault?.data.pending||[]);
  const handler=createAiRoutes({config,accountFor,budget,provider:createDeepSeekProvider({config}),proposals:createProposalStore({proposals:pending}),services});
  const result=await handler({route,body,request,response});
  if(vault && (pending.size || vault.data.pending?.length)){
    vault.data.pending=[...pending].filter(([,p])=>p.expiresAt>Date.now()&&!p.used);await vault.save();
  }
  return result;
}
