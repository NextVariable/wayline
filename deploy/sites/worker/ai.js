import {createAiRoutes} from "../upstream/server/ai/routes.mjs";
import {AiProviderError,createDeepSeekProvider} from "../upstream/server/ai/provider.mjs";
import {readAiConfig} from "../upstream/server/ai/config.mjs";
import {createProposalStore} from "../upstream/server/ai/proposals.mjs";
import {createAiBudget,createMemoryUsageStore} from "../upstream/server/ai/budget.mjs";
import {openVault} from "./storage.js";
export async function ai({env,accountFor,services,route,body,request,response,id}){
  const config=readAiConfig(env);
  if(config.enabled && (!Number.isSafeInteger(Number(env.AI_DAILY_CALL_LIMIT)) || Number(env.AI_DAILY_CALL_LIMIT)<1 || config.baseUrl!=="https://api.deepseek.com")){
    config.enabled=false;config.reason="budget_not_configured";
  }
  const {budget,provider}=await meteredProvider(config,env);
  const vault=route==='/api/ai/status'?null:await openVault(env,id+'/proposals');
  const pending=new Map(vault?.data.pending||[]);
  const handler=createAiRoutes({config,accountFor,budget,provider,proposals:createProposalStore({proposals:pending}),services});
  const result=await handler({route,body,request,response});
  if(vault && (pending.size || vault.data.pending?.length)){
    vault.data.pending=[...pending].filter(([,p])=>p.expiresAt>Date.now()&&!p.used);await vault.save();
  }
  return result;
}

// Price defensively at peak, uncached rates. Keep higher operator estimates.
// https://api-docs.deepseek.com/quick_start/pricing
const scale=1_000_000;
const busy={allowed:false,code:"model_busy",status:429,message:"助手正忙，请稍后再试。"};
async function meteredProvider(config,env){
  const flash=["deepseek-flash","deepseek-v4-flash"].includes(config.model);
  config.dailyBudgetUsd=Math.min(config.dailyBudgetUsd,1);
  config.inputPricePerMTok=Math.max(config.inputPricePerMTok,flash?0.30:1.32);
  config.outputPricePerMTok=Math.max(config.outputPricePerMTok,flash?1.20:3.96);
  const ledger=await openVault(env,"usage");
  const store=createMemoryUsageStore(ledger.data.usage);
  const makeBudget=(now)=>createAiBudget({config,sharedLimit:true,store,now});
  const reserve=Math.ceil(config.taskTokenLimit*config.inputPricePerMTok+
    config.maxOutputTokens*config.outputPricePerMTok);
  const ceiling=Math.floor(config.dailyBudgetUsd*scale);
  let pending;
  const budget={
    snapshot(owner){
      const snapshot=makeBudget().snapshot(owner);
      // A positive balance below one reservation is unusable by the assistant.
      if(Math.round(snapshot.spentUsd*scale)+reserve>ceiling)snapshot.remainingUsd=0;
      return snapshot;
    },
    async begin(args){
      const now=Date.now();
      // Tie settlement to the request's Shanghai date, including across midnight.
      const current=makeBudget(()=>now);
      const answer=current.begin(args);
      if(!answer.allowed)return answer;
      const recent=(ledger.data.recent||[]).filter(t=>now-t<60000);
      if(ledger.data.reservedUntil>now||recent.length>=config.rateLimitPerMinute)return busy;
      const usage=store.read();
      const day=usage.days[current.day];
      const prior=Math.round(day.costUsd*scale);
      if(!Number.isSafeInteger(prior)||prior<0||prior+reserve>ceiling)
        return {allowed:false,code:"budget_exceeded",status:429,message:"今日模型预算不足"};
      // Persist both call count and worst-case expense *before* any paid request.
      // A lost response / interrupted Worker keeps this conservative charge.
      day.costUsd=(prior+reserve)/scale;
      ledger.data.usage=usage;
      ledger.data.recent=[...recent,now];
      ledger.data.reservedUntil=now+Math.max(120000,config.timeoutMs+30000);
      try{await ledger.save()}catch(error){
        if(error.status===409)return busy;
        throw error;
      }
      pending={current,prior};
      return answer;
    },
    async record({usage,unsent=false}){
      const {current,prior}=pending;
      const day=ledger.data.usage.days[current.day];
      let cost=unsent?0:reserve;
      if(Number.isSafeInteger(usage?.inputTokens)&&usage.inputTokens>0&&
         Number.isSafeInteger(usage.outputTokens)&&usage.outputTokens>0&&
         usage.totalTokens===usage.inputTokens+usage.outputTokens){
        day.inputTokens+=usage.inputTokens;
        day.outputTokens+=usage.outputTokens;
        cost=Math.ceil(current.costOf(usage)*scale);
      }
      day.costUsd=(prior+cost)/scale;
      ledger.data.reservedUntil=0;
      await ledger.save();
      store.write(ledger.data.usage);
      pending=undefined;
      return cost/scale;
    },
  };
  const upstream=createDeepSeekProvider({config});
  const provider={async chat(input){
    // Bound message and tool growth on every round, including tool results.
    if(new TextEncoder().encode(JSON.stringify(input)).byteLength>config.taskTokenLimit){
      await budget.record({unsent:true});
      throw new AiProviderError("input_too_long","上下文过长，请缩短问题。");
    }
    try {
      return await upstream.chat(input);
    }catch(error){
      // An upstream timeout might still be billable. Unlock without refunding.
      await budget.record({});
      throw error;
    }
  }};
  return {budget,provider};
}
