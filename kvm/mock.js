"use strict";

/**
 * Mock NusaKVM adapter. It never touches a real device: every action is
 * logged and returned so the demo (and MCP tools) are fully runnable offline.
 */

// 1x1 transparent PNG, standing in for a real HDMI capture.
const PLACEHOLDER_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

class MockKvm {
  constructor() {
    this.name = "mock";
    this.log = [];
  }

  _record(action) {
    const entry = { at: new Date().toISOString(), executed: "mock (not sent to any device)", ...action };
    this.log.push(entry);
    console.log("[kvm:mock]", JSON.stringify(entry));
    return entry;
  }

  async screenshot() {
    this._record({ type: "screenshot" });
    return { mimeType: "image/png", base64: PLACEHOLDER_PNG, note: "placeholder image from the mock adapter" };
  }

  async click({ x, y, button = "left", target } = {}) {
    return this._record({ type: "click", x, y, button, target });
  }

  async type({ text } = {}) {
    return this._record({ type: "type", text });
  }

  async key({ keys } = {}) {
    return this._record({ type: "key", keys });
  }

  async run(action) {
    switch (action.type) {
      case "screenshot": return this.screenshot();
      case "click": return this.click(action);
      case "type": return this.type(action);
      case "key": return this.key(action);
      default: throw new Error(`Unknown KVM action: ${action.type}`);
    }
  }
}

module.exports = { MockKvm };
