const test = require("node:test");
const assert = require("node:assert");
const { findMatch, usedCapacity } = require("../Frontend/match.js");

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
test("full food bank is skipped", () => {
  const used = { "Goonj Food Bank, Noida": 1000 };
  assert.notStrictEqual(findMatch(100, "Okhla Mandi", 50, 40, [], used).best.name, "Goonj Food Bank, Noida");
});
test("only open pickups use capacity", () => {
  const records = [{ ngo: "A", kg: 10, status: "Accepted" }, { ngo: "A", kg: 5, status: "Delivered" }];
  assert.deepStrictEqual(usedCapacity(records), { A: 10 });
});
test("partial match sends only the free space", () => {
  assert.strictEqual(findMatch(5000, "Azadpur Mandi", 50, 40).sendKg, 2000);
});