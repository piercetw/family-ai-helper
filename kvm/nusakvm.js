"use strict";

/**
 * SCAFFOLD — real NusaKVM adapter. Not implemented yet.
 *
 * Intended mapping (TODO, subject to the NusaKVM device API):
 *   screenshot -> HDMI capture frame from the device (GET {NUSAKVM_URL}/api/frame)
 *   click      -> USB HID absolute mouse move + button press
 *   type       -> USB HID keyboard text
 *   key        -> USB HID key chord (e.g. ["ctrl","alt","del"])
 *
 * Every method throws on purpose so the demo can never pretend to control a real machine.
 */

class NusaKvm {
  constructor({ url, token } = {}) {
    this.name = "nusakvm";
    this.url = url;
    this.token = token;
  }
  _todo(what) {
    throw new Error(`NusaKVM.${what}() is a scaffold — implement it against the NusaKVM device API.`);
  }
  async screenshot() { return this._todo("screenshot"); }
  async click() { return this._todo("click"); }
  async type() { return this._todo("type"); }
  async key() { return this._todo("key"); }
  async run(action) { return this._todo(action && action.type); }
}

module.exports = { NusaKvm };
