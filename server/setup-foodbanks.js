// Creates one login for each food bank:  npm run setup -- <password>
const path = require("node:path");
const { openDb, DB_FILE } = require("./db.js");
const { readLogin, createUser } = require("./auth.js");
const { ngos } = require("../Frontend/match.js");

const names = ["robinhood", "feedingindia", "goonj", "akshaya"];   // same order as ngos

try {
  const { password } = readLogin({ username: names[0], password: process.argv[2] });
  const db = openDb(DB_FILE);
  ngos.forEach((n, i) => {
    if (db.prepare("SELECT 1 FROM users WHERE username = ?").get(names[i]))
      return console.log(`${names[i]} already exists, password not changed`);
    createUser(db, names[i], password, "foodbank", n.name);
    console.log(`Created ${names[i]}  (${n.name})`);
  });
} catch (e) {
  console.error(e.message + "\nUsage: npm run setup -- <password>");
  process.exit(1);
}