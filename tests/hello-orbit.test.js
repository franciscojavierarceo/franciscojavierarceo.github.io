const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

function setup(storage = new Map()) {
  const nodes = new Map();
  let now = 0, frame;
  function element() {
    return {
      listeners: {}, style: {}, dataset: {}, children: [], firstChild: {},
      addEventListener(type, handler) { this.listeners[type] = handler; },
      append(el) { this.children.push(el); },
      replaceChildren() { this.children = []; },
      focus() {},
      remove() {},
    };
  }
  const byId = (id) => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const signalLayer = element();
  const lanes = [element(), element(), element()];
  byId("arena").querySelector = () => signalLayer;
  byId("lanes").querySelectorAll = () => lanes;
  vm.runInNewContext(fs.readFileSync("public/arcade/hello-orbit.js", "utf8"), {
    document: { getElementById: byId, createElement: element },
    localStorage: { getItem: (key) => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    performance: { now: () => now },
    requestAnimationFrame: (callback) => { frame = callback; },
  });
  function advance(target) {
    while (now < target) {
      now = Math.min(target, now + 16);
      frame(now);
    }
  }
  return { byId, advance, lanes, signalLayer };
}

const storage = new Map();
const { byId, advance, lanes, signalLayer } = setup(storage);
const arena = byId("arena");
byId("start").listeners.click();
advance(2050);
assert.equal(byId("score").textContent, "01");
arena.listeners.keydown({ key: "ArrowLeft", preventDefault() {} });
assert.equal(arena.dataset.lane, "0");
advance(2700);
assert.equal(byId("score").textContent, "02");
lanes[1].listeners.click();
assert.equal(arena.dataset.lane, "1");
advance(3350);
assert.equal(byId("score").textContent, "03");
advance(20_000);
assert.equal(byId("time").textContent, "00");
assert.equal(byId("status").textContent, "Hello, World!");
assert.ok(Number(storage.get("hello-orbit-best")) >= 3);
assert.equal(setup(storage).byId("best").textContent, byId("best").textContent);
assert.ok(lanes.every((lane) => lane.disabled));
assert.equal(signalLayer.children.length, 0);
byId("start").listeners.click();
assert.equal(byId("score").textContent, "00");
assert.equal(byId("time").textContent, "20");
assert.equal(byId("panel").hidden, true);
assert.ok(lanes.every((lane) => !lane.disabled));
const home = fs.readFileSync("pages/index.js", "utf8");
assert.ok(home.includes('href="/arcade/hello-orbit.html"'));
const html = fs.readFileSync("public/arcade/hello-orbit.html", "utf8");
for (const [, asset] of html.matchAll(/(?:href|src)="(hello-orbit\.[^"]+)"/g)) {
  assert.ok(fs.existsSync(`public/arcade/${asset}`));
}
console.log("Hello, Orbit! game tests passed.");
