#!/usr/bin/env node
"use strict";

/**
 * Minimal MCP server (stdio) — "any screen is a tool".
 *
 * Tools: kvm_screenshot, kvm_click, kvm_type, kvm_key, check_scam, plan_computer_fix
 * Backed by the same transform() and KVM adapter as the web app.
 *
 * SCAFFOLD: the KVM tools talk to the MOCK adapter unless KVM_ADAPTER=nusakvm,
 * and the real NusaKVM adapter (kvm/nusakvm.js) is not implemented yet.
 *
 * IMPORTANT: stdio servers must never write to stdout except MCP messages,
 * so the mock adapter's console.log is redirected to stderr below.
 */

console.log = (...args) => console.error(...args);

const { McpServer } = require("@modelcontextprotocol/sdk/server/mcp.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const { z } = require("zod");
const { transform, kvm } = require("./ai");

const server = new McpServer({ name: "family-ai-helper", version: "1.0.0" });

const asText = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });
const safe = (fn) => async (args) => {
  try { return await fn(args); }
  catch (e) { return { isError: true, content: [{ type: "text", text: e.message }] }; }
};

server.tool("kvm_screenshot", "Capture the current screen of the machine connected to the KVM (mock: placeholder image).", {},
  safe(async () => {
    const shot = await kvm.screenshot();
    return { content: [
      { type: "image", data: shot.base64, mimeType: shot.mimeType },
      { type: "text", text: `adapter=${kvm.name}${shot.note ? " — " + shot.note : ""}` },
    ] };
  }));

server.tool("kvm_click", "Click at screen coordinates on the KVM-connected machine.",
  { x: z.number(), y: z.number(), button: z.enum(["left", "right", "middle"]).optional(), target: z.string().optional() },
  safe(async (a) => asText(await kvm.click(a))));

server.tool("kvm_type", "Type text on the KVM-connected machine.",
  { text: z.string() },
  safe(async (a) => asText(await kvm.type(a))));

server.tool("kvm_key", 'Press a key chord, e.g. ["ctrl","shift","esc"].',
  { keys: z.array(z.string()).min(1) },
  safe(async (a) => asText(await kvm.key(a))));

server.tool("check_scam", "Check a suspicious SMS/LINE message. Returns risk level (低/中/高), reasons and what to do.",
  { text: z.string() },
  safe(async ({ text }) => asText(await transform({ mode: "scam", text }))));

server.tool("plan_computer_fix", "Describe a computer problem; returns a diagnosis and a KVM action plan (dry run, nothing is executed).",
  { problem: z.string() },
  safe(async ({ problem }) => asText(await transform({ mode: "helper", problem, execute: false }))));

(async () => {
  await server.connect(new StdioServerTransport());
  console.error(`family-ai-helper MCP server ready (kvm adapter: ${kvm.name})`);
})();
