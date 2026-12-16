// Login: hashed passwords and session cookies, using only what Node.js provides
const crypto = require("node:crypto");

const WEEK = 7 * 24 * 3600000;
const fail = (status, message) => Object.assign(new Error(message), { status });

// Passwords are never stored, only a salted hash
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}

function checkPassword(password, stored) {
  const [salt, hash] = stored.split(":");
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
}

function readLogin(body = {}) {
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw fail(400, "Username: 3-20 letters, numbers or _");
  if (password.length < 8 || password.length > 100) throw fail(400, "Password: at least 8 characters");
  return { username, password };
}

// role is "donor" or "foodbank"; ngo is the food bank's name
function createUser(db, username, password, role, ngo = null) {
  return Number(db.prepare("INSERT INTO users (username, password, role, ngo) VALUES (?, ?, ?, ?)")
    .run(username, hashPassword(password), role, ngo).lastInsertRowid);
}

function startSession(db, res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(token, userId, Date.now() + WEEK);
  res.cookie("session", token, { httpOnly: true, sameSite: "strict", maxAge: WEEK });
}

const sessionToken = req => /(?:^|;\s*)session=([0-9a-f]+)/.exec(req.headers.cookie || "")?.[1] || "";

// Stops the request unless the user is logged in (and has the right role)
const requireUser = (db, role) => (req, res, next) => {
  req.user = db.prepare(`SELECT users.id, username, role, ngo FROM sessions
    JOIN users ON users.id = sessions.userId WHERE token = ? AND expiresAt > ?`)
    .get(sessionToken(req), Date.now());
  if (!req.user) return next(fail(401, "Please log in."));
  if (role && req.user.role !== role) return next(fail(403, "Your account cannot do this."));
  next();
};

module.exports = { fail, readLogin, createUser, checkPassword, startSession, sessionToken, requireUser };