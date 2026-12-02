"use strict";

/**
 * SCAFFOLD — LINE webhook for the scam checker.
 *
 * Flow: user forwards a suspicious text to the Official Account
 *   -> LINE POSTs events to /webhook/line
 *   -> we run transform({mode:"scam"})
 *   -> we answer with the free Reply API (replyToken), as text (Flex card is a TODO).
 *
 * Real vs scaffold:
 *   - Signature check and Reply API call are real code, but untested against LINE.
 *   - Without LINE_CHANNEL_ACCESS_TOKEN the reply is only logged and returned in the response.
 *   - Image messages (screenshots) are not handled yet (TODO: fetch content, send to a vision model).
 *   - Flex Message card with risk color is a TODO.
 */

const crypto = require("crypto");
const express = require("express");
const { transform } = require("./ai");

function formatReply(r) {
  const icon = r.risk === "高" ? "🚨" : r.risk === "中" ? "⚠️" : "✅";
  return [
    `${icon} 風險：${r.risk}（${r.score}/100）`,
    "",
    "原因：",
    ...r.reasons.map((x) => `• ${x}`),
    "",
    "建議：",
    ...r.actions.map((x, i) => `${i + 1}. ${x}`),
  ].join("\n").slice(0, 4900); // LINE text limit is 5000 chars
}

function verifySignature(rawBody, signature, secret) {
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature || "");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function lineReply(replyToken, text) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    console.log("[line:stub] would reply:\n" + text);
    return { sent: false, reason: "LINE_CHANNEL_ACCESS_TOKEN not set (stub)" };
  }
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ replyToken, messages: [{ type: "text", text }] }),
  });
  return { sent: res.ok, status: res.status };
}

function lineRouter() {
  const router = express.Router();
  // Raw body is required for the signature check.
  router.post("/webhook/line", express.raw({ type: "*/*", limit: "1mb" }), async (req, res) => {
    const secret = process.env.LINE_CHANNEL_SECRET;
    if (secret && !verifySignature(req.body, req.get("x-line-signature"), secret)) {
      return res.status(401).json({ error: "bad signature" });
    }
    let payload;
    try { payload = JSON.parse(req.body.toString("utf8") || "{}"); }
    catch { return res.status(400).json({ error: "invalid JSON" }); }

    const replies = [];
    for (const ev of payload.events || []) {
      if (ev.type !== "message") continue;
      if (ev.message.type === "text") {
        const result = await transform({ mode: "scam", text: ev.message.text });
        const text = formatReply(result);
        replies.push({ text, line: await lineReply(ev.replyToken, text) });
      } else {
        const text = "目前只能判讀文字訊息，請把訊息內容複製貼上給我。（截圖判讀還在開發中）";
        replies.push({ text, line: await lineReply(ev.replyToken, text) });
      }
    }
    res.json({ ok: true, replies });
  });
  return router;
}

module.exports = { lineRouter, formatReply };
