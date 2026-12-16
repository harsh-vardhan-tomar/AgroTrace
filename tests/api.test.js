const test = require("node:test");
const assert = require("node:assert");
const { createApp } = require("../server/server.js");
const { openDb } = require("../server/db.js");
const { createUser } = require("../server/auth.js");
const { ngos } = require("../Frontend/match.js");

const PASSWORD = "test-password";

// Each test gets its own empty database in memory
async function start(t) {
  const db = openDb(":memory:");
  ngos.forEach((n, i) => createUser(db, "bank" + i, PASSWORD, "foodbank", n.name));
  const server = createApp(db).listen(0);
  await new Promise(r => server.once("listening", r));
  t.after(() => server.close());

  // A client remembers its own session cookie, like a browser
  const client = () => {
    let cookie = "";
    return async (path, body, method = body ? "POST" : "GET") => {
      const res = await fetch(`http://localhost:${server.address().port}/api/${path}`, {
        method, headers: { "Content-Type": "application/json", cookie }, body: body && JSON.stringify(body)
      });
      cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      return { code: res.status, ...(await res.json()) };
    };
  };
  const login = async (path, username, password = PASSWORD) => {
    const call = client();
    await call(path, { username, password });
    return call;
  };
  return {
    client,
    donor: (name = "farmer") => login("register", name),
    bank: ngo => login("login", "bank" + ngos.findIndex(n => n.name === ngo))
  };
}

// A donor's first sample batch of potatoes
async function declare(donor) {
  const batch = (await donor("state")).batches.find(b => b.crop === "Potatoes");
  return donor("declare", { crop: "Potatoes", kg: batch.kg, loc: batch.loc, temp: 8, hum: 90, age: 240, batchId: batch.id });
}

test("data needs a login", async t => {
  const { client } = await start(t);
  assert.strictEqual((await client()("state")).code, 401);
});
test("wrong password is refused", async t => {
  const { client } = await start(t);
  assert.strictEqual((await client()("login", { username: "bank0", password: "wrong-password" })).code, 401);
});
test("username cannot be taken twice", async t => {
  const { donor, client } = await start(t);
  await donor("farmer");
  assert.strictEqual((await client()("register", { username: "farmer", password: PASSWORD })).code, 409);
});
test("a donor cannot see or delete another donor's data", async t => {
  const { donor } = await start(t);
  const a = await donor("first"), b = await donor("second");
  const id = (await a("state")).batches[0].id;
  assert.ok((await b("state")).batches.every(x => x.id !== id));
  await b("batches/" + id, undefined, "DELETE");
  assert.ok((await a("state")).batches.some(x => x.id === id));
});
test("declare, accept, pick up and deliver", async t => {
  const { donor, bank } = await start(t);
  const d = await donor();
  const ngo = (await declare(d)).match.best.name;
  const b = await bank(ngo);
  assert.strictEqual((await d("records/1/status", { status: "Accepted" })).code, 409);
  assert.strictEqual((await b("records/1/status", { status: "Accepted" })).status, "Accepted");
  assert.strictEqual((await d("records/1/status", { status: "Picked up" })).status, "Picked up");
  assert.strictEqual((await d("records/1/status", { status: "Delivered" })).status, "Delivered");
});
test("only the chosen food bank can act on a request", async t => {
  const { donor, bank } = await start(t);
  const chosen = (await declare(await donor())).match.best.name;
  const other = await bank(ngos.find(n => n.name !== chosen).name);
  assert.strictEqual((await other("records/1/status", { status: "Accepted" })).code, 404);
  assert.strictEqual((await (await bank(chosen))("records/1/reject", {})).code, 200);
});
test("a batch cannot be declared twice", async t => {
  const { donor } = await start(t);
  const d = await donor();
  await declare(d);
  assert.strictEqual((await declare(d)).code, 409);
});
test("bad input is refused", async t => {
  const { donor } = await start(t);
  const d = await donor();
  assert.strictEqual((await d("declare", { crop: "Mango" })).code, 400);
});
test("logout ends the session", async t => {
  const { donor } = await start(t);
  const d = await donor();
  await d("logout", {});
  assert.strictEqual((await d("state")).code, 401);
});