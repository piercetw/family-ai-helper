"use strict";

/**
 * transform(input) — the single entry point shared by the web UI,
 * the LINE webhook and the MCP server.
 *
 *   { mode: "scam",   text }                         -> risk level, reasons, actions
 *   { mode: "helper", problem, screenshot?, execute? } -> diagnosis + KVM action plan
 *
 * Default path: rule-based mock, no network calls, no API key needed.
 * Optional LLM path: set AI_API_KEY (OpenAI-compatible endpoint). On any
 * failure it falls back to the mock so the demo never breaks.
 */

const { analyze } = require("./scam");
const { mockPlan } = require("./helper");
const { createKvm } = require("./kvm");

const kvm = createKvm();

async function chatJson(system, user) {
  const base = (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.AI_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: process.env.AI_MODEL || "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
  const data = await res.json();
  return JSON.parse(data.choices[0].message.content);
}

async function scamTransform({ text }) {
  const base = analyze(text);
  const out = { mode: "scam", input: text, ...base, provider: "mock-rules" };
  if (!process.env.AI_API_KEY) return out;
  try {
    const llm = await chatJson(
      "你是台灣的反詐騙助手。判讀使用者貼的簡訊或 LINE 訊息。只回 JSON：" +
        '{"risk":"低|中|高","reasons":[string],"actions":[string]}，用繁體中文，語氣簡單給長輩看得懂。' +
        `規則引擎的初步結果供你參考：${JSON.stringify({ risk: base.risk, reasons: base.reasons })}`,
      String(text),
    );
    return { ...out, risk: llm.risk || out.risk, reasons: llm.reasons || out.reasons, actions: llm.actions || out.actions, provider: "llm+rules" };
  } catch (err) {
    console.warn("LLM path failed, using rules:", err.message);
    return { ...out, provider: "mock-rules (llm failed)" };
  }
}

async function helperTransform({ problem, screenshot, execute }) {
  let plan = mockPlan({ problem, hasScreenshot: Boolean(screenshot) });
  let provider = "mock-playbooks";
  if (process.env.AI_API_KEY) {
    try {
      const llm = await chatJson(
        "你是替長輩遠端修電腦的助手，透過 KVM 只能做 screenshot/click/type/key 四種動作。只回 JSON：" +
          '{"diagnosis":string,"safety":string,"needsConfirmation":boolean,"actions":[{"type":"screenshot|click|type|key","x"?:number,"y"?:number,"text"?:string,"keys"?:[string],"target"?:string,"why":string}]}。' +
          "不確定座標時用 target 描述；任何刪除、付款、改密碼的動作都要 needsConfirmation=true。繁體中文。",
        String(problem) + (screenshot ? "\n（使用者有附截圖，但此範例未傳給模型，請依描述判斷。）" : ""),
      );
      if (Array.isArray(llm.actions)) {
        plan = { ...plan, diagnosis: llm.diagnosis || plan.diagnosis, safety: llm.safety || plan.safety,
          needsConfirmation: Boolean(llm.needsConfirmation), actions: llm.actions.map((a, i) => ({ step: i + 1, ...a })) };
        provider = "llm";
      }
    } catch (err) {
      console.warn("LLM path failed, using playbooks:", err.message);
      provider = "mock-playbooks (llm failed)";
    }
  }

  const out = { mode: "helper", input: { problem, hasScreenshot: Boolean(screenshot) }, ...plan, kvm: kvm.name, provider };

  // Dry run by default. Executing needs an explicit flag AND no confirmation pending.
  if (execute) {
    if (plan.needsConfirmation) {
      out.executed = false;
      out.executionNote = "這個計畫需要長輩或家人先確認，所以沒有執行。";
    } else {
      const results = [];
      for (const a of out.actions) {
        try { results.push({ step: a.step, ok: true, result: await kvm.run(a) }); }
        catch (e) { results.push({ step: a.step, ok: false, error: e.message }); break; }
      }
      out.executed = true;
      out.executionResults = results;
    }
  } else {
    out.executed = false;
  }
  return out;
}

async function transform(input) {
  const mode = (input && input.mode) || "scam";
  if (mode === "scam") return scamTransform({ text: input.text || "" });
  if (mode === "helper") return helperTransform(input);
  throw new Error(`Unknown mode: ${mode} (use "scam" or "helper")`);
}

module.exports = { transform, kvm };
