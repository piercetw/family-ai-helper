"use strict";

/**
 * KVM adapter interface (all adapters implement these async methods):
 *   screenshot()                     -> { mimeType, base64 }
 *   click({ x, y, button?, target? })-> action log entry
 *   type({ text })                   -> action log entry
 *   key({ keys: string[] })          -> action log entry
 *   run(action)                      -> dispatches by action.type
 *
 * Default is the mock. Setting KVM_ADAPTER=nusakvm selects the scaffold,
 * which throws until the real device API is wired in.
 */

const { MockKvm } = require("./mock");
const { NusaKvm } = require("./nusakvm");

function createKvm() {
  if (process.env.KVM_ADAPTER === "nusakvm") {
    return new NusaKvm({ url: process.env.NUSAKVM_URL, token: process.env.NUSAKVM_TOKEN });
  }
  return new MockKvm();
}

module.exports = { createKvm, MockKvm, NusaKvm };
