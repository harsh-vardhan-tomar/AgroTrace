const test = require("node:test");
const assert = require("node:assert");
const { findMatch } = require("../Frontend/match.js");

test("nearest food bank is chosen", () => {
  assert.strictEqual(findMatch(100, "Okhla Mandi", 50, 40).best.name, "Goonj Food Bank, Noida");
});
test("expired food is blocked", () => {
  assert.strictEqual(findMatch(100, "Okhla Mandi", 100, 0).ok, false);
});
test("food that spoils on the way is blocked", () => {
  assert.strictEqual(findMatch(100, "Sonipat Cold Store", 99, 0.5).ok, false);
});
test("too large a quantity is partial", () => {
  assert.strictEqual(findMatch(5000, "Azadpur Mandi", 50, 40).partial, true);
});
test("rejected food banks are skipped", () => {
  const first = findMatch(100, "Okhla Mandi", 50, 40).best.name;
  assert.notStrictEqual(findMatch(100, "Okhla Mandi", 50, 40, [first]).best.name, first);
});