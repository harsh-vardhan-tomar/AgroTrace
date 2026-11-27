const test = require("node:test");
const assert = require("node:assert");
const { estimateRisk, formatLeft } = require("../Frontend/risk.js");

test("ideal conditions give the published shelf life", () => {
  assert.strictEqual(estimateRisk("Tomatoes", 10, 95, 0).hoursLeft, 8 * 24);
});
test("heat shortens life and raises risk", () => {
  assert.ok(estimateRisk("Tomatoes", 31, 90, 0).risk > estimateRisk("Tomatoes", 15, 90, 0).risk);
});
test("dry air shortens life", () => {
  assert.ok(estimateRisk("Spinach", 5, 60, 0).hoursLeft < estimateRisk("Spinach", 5, 95, 0).hoursLeft);
});
test("expired batch is risk 100", () => {
  assert.deepStrictEqual(estimateRisk("Spinach", 30, 50, 1000), { risk: 100, hoursLeft: 0 });
  assert.strictEqual(formatLeft(0), "0 hrs");
});
test("unknown crop is rejected", () => {
  assert.throws(() => estimateRisk("Mango", 20, 90, 0));
});