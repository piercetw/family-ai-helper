"use strict";

const path = require("path");
const express = require("express");
const { transform, kvm } = require("./ai");
const { lineRouter } = require("./line");
const sample = require("./data/sample.json");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// LINE webhook needs the raw body, so mount it before express.json().
app.use(lineRouter());
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/sample", (_req, res) => res.json(sample));

// One endpoint for every mode: POST { mode: "scam" | "helper", ... }
app.post("/api/transform", async (req, res) => {
  try {
    const input = req.body && Object.keys(req.body).length > 0 ? req.body : sample.scam[0];
    res.json(await transform(input));
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message || "Transform failed" });
  }
});

// Convenience alias for the scam checker.
app.post("/api/check-scam", async (req, res) => {
  try {
    const text = req.body && req.body.text;
    if (!text) return res.status(400).json({ error: 'Body must be { "text": "..." }' });
    res.json(await transform({ mode: "scam", text }));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// What the mock KVM adapter has "done" so far (for the demo UI).
app.get("/api/kvm/log", (_req, res) => res.json({ adapter: kvm.name, log: kvm.log || [] }));

app.listen(PORT, () => {
  console.log(`family-ai-helper listening on http://localhost:${PORT}`);
});
