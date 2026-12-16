const test = require("node:test");
const assert = require("node:assert");
const { createApp } = require("../server/server.js");
const { openDb, resetData } = require("../server/db.js");

// Each test gets its own empty database in memory
async function start(t) {
  const db = openDb(":memory:");
  resetData(db);
  const server = createApp(db).listen(0);
  await new Promise(r => server.once("listening", r));
  t.after(() => server.close());
  return async (path, body) => {
    const res = await fetch(`http://localhost:${server.address().port}/api/${path}`, body && {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    return { code: res.status, ...(await res.json()) };
  };
}

const form = { crop: "Potatoes", kg: 800, loc: "Sonipat Cold Store", temp: 8, hum: 90, age: 240, batchId: "B-103" };

test("declaring saves a record", async t => {
  const call = await start(t);
  assert.strictEqual((await call("declare", form)).match.ok, true);
  assert.strictEqual((await call("state")).records[0].status, "Declared");
});
test("a batch cannot be declared twice", async t => {
  const call = await start(t);
  await call("declare", form);
  assert.strictEqual((await call("declare", form)).code, 409);
});
test("bad input is refused", async t => {
  const call = await start(t);
  assert.strictEqual((await call("declare", { ...form, kg: -5 })).code, 400);
  assert.strictEqual((await call("batches", { ...form, crop: "Mango" })).code, 400);
});
test("status cannot skip steps", async t => {
  const call = await start(t);
  await call("declare", form);
  assert.strictEqual((await call("records/1/status", { status: "Delivered" })).code, 409);
  assert.strictEqual((await call("records/1/status", { status: "Accepted" })).status, "Accepted");
});
test("reject moves the request to another food bank", async t => {
  const call = await start(t);
  const first = (await call("declare", form)).match.best.name;
  const next = (await call("records/1/reject", {})).ngo;
  assert.ok(next && next !== first);
});