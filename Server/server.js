// AgroTrace backend: serves the website and the API
const path = require("node:path");
const express = require("express");
const { openDb, addBatch, resetData } = require("./db.js");
const { CROPS, estimateRisk } = require("../Frontend/risk.js");
const { LOCATIONS, usedCapacity, findMatch } = require("../Frontend/match.js");

const fail = (status, message) => Object.assign(new Error(message), { status });

// Never trust data from the browser: check every field
function readForm(body = {}) {
  const num = (name, min, max) => {
    const n = body[name];
    if (typeof n !== "number" || !Number.isFinite(n) || n < min || n > max) throw fail(400, "Invalid " + name);
    return n;
  };
  if (!Object.hasOwn(CROPS, body.crop)) throw fail(400, "Invalid crop");
  if (!Object.hasOwn(LOCATIONS, body.loc)) throw fail(400, "Invalid location");
  return { crop: body.crop, loc: body.loc, kg: num("kg", 1, 100000), temp: num("temp", -10, 55),
           hum: num("hum", 0, 100), age: num("age", 0, 10000) };
}

function createApp(db) {
  const app = express();
  app.use(express.json({ limit: "10kb" }));
  app.use(express.static(path.join(__dirname, "..", "Frontend")));

  const allBatches = () => db.prepare("SELECT * FROM batches").all();
  const allRecords = () => db.prepare("SELECT * FROM records ORDER BY id").all()
    .map(r => ({ ...r, rejected: JSON.parse(r.rejected) }));
  const getRecord = id => {
    const r = allRecords().find(x => x.id === Number(id));
    if (!r) throw fail(404, "Request not found");
    return r;
  };
  const setStatus = (id, status) => db.prepare("UPDATE records SET status = ? WHERE id = ?").run(status, id);

  // All changes in one action are saved together, or not at all
  const transaction = fn => {
    db.exec("BEGIN");
    try { const result = fn(); db.exec("COMMIT"); return result; }
    catch (e) { db.exec("ROLLBACK"); throw e; }
  };

  app.get("/api/state", (req, res) => res.json({ batches: allBatches(), records: allRecords() }));

  app.post("/api/batches", (req, res) => {
    const { age, ...f } = readForm(req.body);
    res.status(201).json({ id: addBatch(db, { ...f, harvestedAt: Date.now() - age * 3600000 }) });
  });

  app.delete("/api/batches/:id", (req, res) => {
    db.prepare("DELETE FROM batches WHERE id = ?").run(req.params.id);
    res.json({ ok: true });
  });

  app.post("/api/declare", (req, res) => {
    const f = readForm(req.body);
    const notes = String(req.body.notes || "").slice(0, 500);
    const r = estimateRisk(f.crop, f.temp, f.hum, f.age);

    res.json(transaction(() => {
      // Link to the batch only if the crop was not changed in the form
      const batch = allBatches().find(b => b.id === req.body.batchId && b.crop === f.crop);
      if (batch && allRecords().some(x => x.batchId === batch.id && !["Cancelled", "Unmatched"].includes(x.status)))
        throw fail(409, "This batch is already declared.");

      const m = findMatch(f.kg, f.loc, r.risk, r.hoursLeft, [], usedCapacity(allRecords()));
      if (!m.ok) return { match: m, ...r };

      const harvestedAt = batch ? batch.harvestedAt : Math.round(Date.now() - f.age * 3600000);
      // The batch keeps only what is being sent; the rest becomes a new batch
      const total = batch ? Math.max(batch.kg, f.kg) : f.kg;
      if (batch) db.prepare("UPDATE batches SET kg = ? WHERE id = ?").run(m.sendKg, batch.id);
      if (total > m.sendKg) addBatch(db, { ...f, kg: total - m.sendKg, harvestedAt });

      db.prepare(`INSERT INTO records (batchId, crop, kg, loc, temp, hum, harvestedAt, expiresAt, ngo, notes, status, at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Declared', ?)`)
        .run(batch ? batch.id : null, f.crop, m.sendKg, f.loc, f.temp, f.hum, harvestedAt,
             Math.round(Date.now() + r.hoursLeft * 3600000), m.best.name, notes, Date.now());
      return { match: m, ...r };
    }));
  });

  app.post("/api/records/:id/status", (req, res) => {
    const record = getRecord(req.params.id);
    // Which status can follow which
    const allowed = {
      Declared: ["Accepted", "Cancelled"],
      Accepted: ["Picked up", "Cancelled"],
      "Picked up": ["Delivered", "Cancelled"]
    };
    let status = req.body?.status;
    if (!allowed[record.status]?.includes(status)) throw fail(409, `Cannot change ${record.status} to ${status}`);
    // Expired food must not be accepted, picked up or delivered
    if (status !== "Cancelled" && Date.now() >= record.expiresAt) status = "Expired";
    setStatus(record.id, status);
    res.json({ status });
  });

  // Send the request to the next food bank that has not rejected it
  app.post("/api/records/:id/reject", (req, res) => {
    res.json(transaction(() => {
      const r = getRecord(req.params.id);
      if (r.status !== "Declared") throw fail(409, "This request is no longer pending.");
      const rejected = [...r.rejected, r.ngo];
      db.prepare("UPDATE records SET rejected = ? WHERE id = ?").run(JSON.stringify(rejected), r.id);

      const hours = Math.max(0, (r.expiresAt - Date.now()) / 3600000);
      const m = findMatch(r.kg, r.loc, 0, hours, rejected, usedCapacity(allRecords()));
      if (!m.ok) { setStatus(r.id, "Unmatched"); return { ngo: null }; }

      if (m.partial) addBatch(db, { ...r, kg: r.kg - m.sendKg });
      db.prepare("UPDATE records SET ngo = ?, kg = ? WHERE id = ?").run(m.best.name, m.sendKg, r.id);
      return { ngo: m.best.name };
    }));
  });

  app.post("/api/reset", (req, res) => {
    transaction(() => resetData(db));
    res.json({ ok: true });
  });

  app.use((err, req, res, next) => {
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? err.message : "Server error" });
  });

  return app;
}

if (require.main === module) {
  const db = openDb(path.join(__dirname, "agrotrace.db"));
  if (!db.prepare("SELECT COUNT(*) AS n FROM batches").get().n &&
      !db.prepare("SELECT COUNT(*) AS n FROM records").get().n) resetData(db);
  const port = process.env.PORT || 3000;
  createApp(db).listen(port, () => console.log(`AgroTrace running at http://localhost:${port}`));
}

module.exports = { createApp };