// SQLite database, using the module built into Node.js (no extra install)
const { DatabaseSync } = require("node:sqlite");

// New file name, because the tables changed when login was added
const DB_FILE = require("node:path").join(__dirname, "agrotrace-v2.db");

const hoursAgo = h => Date.now() - h * 3600000;

function openDb(file) {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
      role TEXT NOT NULL, ngo TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, userId INTEGER NOT NULL, expiresAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS batches (
      id TEXT PRIMARY KEY, userId INTEGER NOT NULL, crop TEXT NOT NULL, kg REAL NOT NULL, loc TEXT NOT NULL,
      temp REAL NOT NULL, hum REAL NOT NULL, harvestedAt INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      id INTEGER PRIMARY KEY AUTOINCREMENT, userId INTEGER NOT NULL, batchId TEXT, crop TEXT NOT NULL, kg REAL NOT NULL,
      loc TEXT NOT NULL, temp REAL NOT NULL, hum REAL NOT NULL, harvestedAt INTEGER NOT NULL,
      expiresAt INTEGER NOT NULL, ngo TEXT NOT NULL, notes TEXT, status TEXT NOT NULL,
      rejected TEXT NOT NULL DEFAULT '[]', at INTEGER NOT NULL
    );`);
  return db;
}

function addBatch(db, b) {
  const { max } = db.prepare("SELECT MAX(CAST(SUBSTR(id, 3) AS INTEGER)) AS max FROM batches").get();
  // Also look at history, so an old batch number is never used again
  const old = db.prepare("SELECT MAX(CAST(SUBSTR(batchId, 3) AS INTEGER)) AS max FROM records").get().max;
  const id = "B-" + (Math.max(100, max || 0, old || 0) + 1);
  db.prepare("INSERT INTO batches VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(id, b.userId, b.crop, b.kg, b.loc, b.temp, b.hum, Math.round(b.harvestedAt));
  return id;
}

// Replaces one donor's data with sample batches
function resetData(db, userId) {
  db.prepare("DELETE FROM batches WHERE userId = ?").run(userId);
  db.prepare("DELETE FROM records WHERE userId = ?").run(userId);
  [
    { crop: "Tomatoes", kg: 120, loc: "Azadpur Mandi",      temp: 31, hum: 62, harvestedAt: hoursAgo(12) },
    { crop: "Spinach",  kg: 45,  loc: "Ghazipur Mandi",     temp: 12, hum: 88, harvestedAt: hoursAgo(12) },
    { crop: "Potatoes", kg: 800, loc: "Sonipat Cold Store", temp: 8,  hum: 90, harvestedAt: hoursAgo(240) },
    { crop: "Bananas",  kg: 200, loc: "Okhla Mandi",        temp: 29, hum: 70, harvestedAt: hoursAgo(24) }
  ].forEach(b => addBatch(db, { ...b, userId }));
}

module.exports = { DB_FILE, openDb, addBatch, resetData };