import { createHash, randomBytes } from "node:crypto";
import {routeValidityMs} from "../../shared/route-input.mjs";
/**
 * HTTP surface for the AI harness. Kept separate from server/index.mjs so the
 * same handlers can be exercised in tests with a mock provider.
 */
import { isDemoRequest, demoResponse } from "../demo-guard.mjs";
import { aiStatusPayload } from "./config.mjs";
import { ContextError, sanitizeCopilotContext } from "./context.mjs";
import { shanghaiDay } from "./schemas.mjs";
import { runCopilot, runIntake } from "./harness.mjs";

const INVALID_MODEL_CODES = new Set(["invalid_output", "empty_result", "empty_input", "invalid_arguments"]);

function intakeStatus(result) {
  if (result.ok) return 200;
  if (result.code === "daily_limit" || result.code === "budget_exceeded" || result.code === "rate_limited") return 429;
  if (INVALID_MODEL_CODES.has(result.code)) return 422;
  return result.status ?? 503;
}

export function createAiRoutes({ config, budget, provider, proposals, services, accountFor, now = Date.now }) {
  return async function handleAiRoute({ route, body, request, response }) {
    if (!route.startsWith("/api/ai/")) return null;
    const payload = body && typeof body === "object" ? body : {};
    if (isDemoRequest(request, payload)) return { status: 403, payload: demoResponse };
    const account = accountFor ? await accountFor(request) : null;
    const requestedOwner = typeof payload.owner === "string" ? payload.owner.trim().slice(0, 120) : "";

    const accountOwner = account?.id ? "google:" + account.id : null;
    if ((requestedOwner.startsWith("google:") && requestedOwner !== accountOwner) ||
        (account && requestedOwner && requestedOwner !== accountOwner && requestedOwner !== account.id) ||
        (!account && /^[a-f0-9]{64}$/i.test(requestedOwner)))
      return { status:403, payload:{ok:false,code:"owner_mismatch",error:"请切换到对应账号后重试"} };
    // All guest workspaces share one spending limit. Proposals belong to one browser and workspace.
    const budgetOwner = accountOwner ?? "guest";
    if (route === "/api/ai/status")
      return {status:200,payload:aiStatusPayload(config,budget.snapshot(budgetOwner))};
    if (!requestedOwner) return {status:400,payload:{ok:false,code:"owner_required",error:"请重新打开当前空间"}};
    let owner = accountOwner;
    if (!owner) {
      let token = /(?:^|;\s*)wayline_ai_session=([a-f0-9]{64})(?:;|$)/.exec(request.headers?.cookie || "")?.[1];
      if (!token) {
        token = randomBytes(32).toString("hex");
        const secure = process.env.PUBLIC_ORIGIN?.startsWith("https://") ? "; Secure" : "";
        response?.setHeader("Set-Cookie", "wayline_ai_session=" + token + "; Path=/api/ai; HttpOnly; SameSite=Strict" + secure);
      }
      owner = "guest:" + createHash("sha256").update(token + ":" + requestedOwner).digest("hex");
    }

    if (route === "/api/ai/intake") {
      // The client sends the full local pool (system + saved places); truncating
      // too early dropped the user's own places and silently lost place matches.
      const places = (Array.isArray(payload.places) ? payload.places : []).slice(0, 120).flatMap((place) => {
        if (!place || typeof place !== "object") return [];
        const id = String(place.id ?? "").slice(0, 120);
        const name = String(place.name ?? "").slice(0, 80);
        const city = String(place.city ?? "").slice(0, 40);
        return id && name ? [{ id, name, city }] : [];
      });
      const result = await runIntake({
        provider,
        budget,
        config,
        input: { owner: budgetOwner, text: payload.text },
        places,
        now: now(),
      });
      return { status: intakeStatus(result), payload: result };
    }

    if (route === "/api/ai/copilot") {
      let context;
      try {
        context = sanitizeCopilotContext(payload.context, { owner: requestedOwner, now: now() });
      } catch (error) {
        if (error instanceof ContextError)
          return { status: error.status ?? 400, payload: { ok: false, code: error.code, error: error.message } };
        return { status: 400, payload: { ok: false, code: "invalid_context", error: "上下文格式无效" } };
      }
      // Workspace snapshots combine calendar, mailbox and local data. Their
      // provenance is not independently verifiable here. Use them locally only.
      const latest = Array.isArray(payload.messages) ? payload.messages.at(-1) : null;
      if (latest?.role !== "user" || typeof latest.content !== "string" || !latest.content.trim())
        return { status: 422, payload: { ok: false, code: "empty_input" } };
      const question = latest.content.trim();
      let localAnswer;
      if (/缺.*地点|地点.*(补全|待确认)/.test(question)) {
        const missing = context.events.filter(event => !event.placeId && !event.stale && !event.allDay);
        localAnswer = missing.length ? missing.map(event => event.title).join("、") + "。可在今天的安排旁点「补全地点」。" : "当前没有需要补全地点的定时安排。";
      } else if (/当前出行|这趟出差/.test(question) && !/订单|通勤|多久|冲突|出发|交通|地铁|打车|驾车|路线|来得及/.test(question))
        localAnswer = context.trips.map(trip => [trip.title,trip.startDate,trip.endDate].join(" · ")).join("；") || "当前还没有归组的出差。";
      else if (/酒店到会议地点要多久/.test(question))
        localAnswer = "请在行程中选择酒店和会议之间的路段，核对这两个地点之间的耗时。";
      else if (/通勤|多久|出发|来得及|准时|赶得上|路线|交通方式|地铁|打车|自驾|走路/.test(question)) {
        const departureQuestion = /出发/.test(question);
        localAnswer = context.commutes.map(leg => {
          const from = context.events.find(event => event.id === leg.fromEventId);
          const to = context.events.find(event => event.id === leg.toEventId);
          if (!from || !to) return "";
          const pair = context.routePairs.find(pair => pair.fromEventId === from.id && pair.toEventId === to.id);
          const future = Date.parse(pair?.departure || from.end) > now();
          const prefix = from.title + " → " + to.title + "：";
          if (leg.status === "overlap") return prefix + "两场安排时间重叠，请先核对会议时间。";
          if (from.stale || to.stale || leg.pending || ["pending","stale","overlap"].includes(leg.status) ||
              leg.routeMinutes == null || !leg.observedAt || leg.source !== "amap" ||
              leg.observedAt > now() + 60_000 || now() - leg.observedAt > routeValidityMs(leg.mode, future))
            return prefix + (leg.pending && leg.advice ? leg.advice : "请在时间线上刷新这段路线后再判断。");
          if (departureQuestion && !leg.latestDeparture) return prefix + "出发时间待确认。";
          const time = leg.latestDeparture && new Intl.DateTimeFormat("zh-CN",{timeZone:"Asia/Shanghai",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(new Date(leg.latestDeparture));
          const mode = ({driving:"打车",selfDrive:"自驾",transit:"地铁公交",walking:"步行"})[leg.mode] || "所选方式";
          return prefix + (departureQuestion ? "建议 " + time + " 前出发" : mode + "路线约 " + leg.routeMinutes + " 分钟" + (leg.advice ? "，" + leg.advice : "")) + (leg.reference ? "（参考）" : "");
        }).filter(Boolean).join("；") || "当前没有可核对的路段。请先在时间线上查看路线。";
      } else if (/时间冲突|待核对/.test(question))
        localAnswer = context.actions.map(item => item.problem || item.title).join("；") || "暂时没有需要核对的提醒。";
      else if (/订单|已订|预订情况/.test(question))
        localAnswer = context.bookings.map(item => item.title).filter(Boolean).join("；") || "当前行程还没有关联订单。";
      else if (/今天.*安排|明天.*安排/.test(question)) {
        const day = shanghaiDay(now() + (question.includes("明天") ? 86_400_000 : 0));
        localAnswer = context.events.filter(item => shanghaiDay(Date.parse(item.start)) === day)
          .map(item => item.title).join("、") || "这一天还没有安排。";
      }
      if (localAnswer) return { status: 200, payload: { ok: true, message: localAnswer, trace: [], proposal: null } };
      const modelContext = sanitizeCopilotContext({}, { owner: "workspace", now: now() });
      const result = await runCopilot({
        provider,
        budget,
        config,
        proposals,
        input: { owner, messages: [latest] },
        budgetOwner,
        context: { ...modelContext, revision: context.revision },
        services,
        now: now(),
      });
      const status = result.ok ? 200
        : result.code === "daily_limit" || result.code === "budget_exceeded" || result.code === "rate_limited" ? 429
          : INVALID_MODEL_CODES.has(result.code) ? 422
            : result.status ?? 503;
      return { status, payload: result };
    }

    if (route === "/api/ai/confirm") {
      const result = proposals.confirm({
        owner,
        proposalId: payload.proposalId,
        baseVersion: payload.baseVersion,
        payloadHash: payload.payloadHash,
      });
      return { status: result.status ?? (result.ok ? 200 : 409), payload: result };
    }

    return { status: 404, payload: { ok: false, code: "not_found", error: "未知的 AI 接口" } };
  };
}
