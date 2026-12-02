"use strict";
// Tiny smoke test: node test.js (no server needed)
const assert = require("assert");
const { transform } = require("./ai");
const sample = require("./data/sample.json");

(async () => {
  const hi = await transform(sample.scam[0]);
  assert.strictEqual(hi.risk, "高", "phishing sample should be high risk");
  const lo = await transform(sample.scam[1]);
  assert.strictEqual(lo.risk, "低", "family chat should be low risk");
  const inv = await transform(sample.scam[2]);
  assert.strictEqual(inv.risk, "高", "investment scam should be high risk");
  const h = await transform({ ...sample.helper[0], execute: true });
  assert.strictEqual(h.playbook, "popup-ad");
  assert.ok(h.executed && h.executionResults.every((r) => r.ok));
  console.log("OK", { phishing: hi.score, family: lo.score, invest: inv.score, helperSteps: h.actions.length });
})().catch((e) => { console.error(e); process.exit(1); });
