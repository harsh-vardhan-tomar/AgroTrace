// Copy of the server data, refreshed by refresh()
let batches = [];
let records = [];
let currentId = null;                // batch being declared, if opened from a card
let view = "dash";
let user = null;                     // who is logged in

const STEPS = ["Declared", "Accepted", "Picked up", "Delivered"];

const $ = id => document.getElementById(id);
const value = id => $(id).value.trim();
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

// Batch + its current risk (calculated in risk.js)
function withRisk(b) {
  const age = (Date.now() - b.harvestedAt) / 3600000;
  const r = estimateRisk(b.crop, b.temp, b.hum, age);
  return { ...b, age, risk: r.risk, hoursLeft: r.hoursLeft, left: formatLeft(r.hoursLeft) };
}

const isDeclared = id => records.some(r => r.batchId === id && !["Cancelled", "Unmatched"].includes(r.status));

function level(r) { return r >= 70 ? "high" : r >= 40 ? "medium" : ""; }
function label(r) { return r >= 100 ? "Expired" : r >= 70 ? "High risk" : r >= 40 ? "Watch" : "Safe"; }

// ---------- Dashboard ----------
function renderCards() {
  $("cards").innerHTML = batches.map(withRisk).map(b => `
    <div class="card ${level(b.risk)}">
      <span class="badge">${label(b.risk)}</span>
      <h3>${esc(b.crop)}</h3>
      <p class="muted">${esc(b.id)} · ${esc(b.kg)} kg · ${esc(b.loc)}</p>
      <div class="bar"><div style="width:${b.risk}%"></div></div>
      <div class="small"><span>Spoilage risk ${b.risk}%</span><span>${b.left} left</span></div>
      <div class="small"><span>🌡 ${esc(b.temp)}°C</span><span>💧 ${esc(b.hum)}%</span></div>
      <button class="btn" onclick="declare('${esc(b.id)}')" ${b.hoursLeft <= 0 || isDeclared(b.id) ? "disabled" : ""}>
        ${isDeclared(b.id) ? "Already declared" : "Declare surplus"}</button>
      <button class="btn light" onclick="removeBatch('${esc(b.id)}')">Delete</button>
    </div>`).join("") || "<p>No batches yet. Use Declare surplus to add one.</p>";
}

// Banner at the top: red if any batch is high risk, amber if only "Watch" batches
function renderAlert() {
  const el = $("alert");
  const open  = batches.map(withRisk).filter(b => b.hoursLeft > 0 && !isDeclared(b.id));
  const high  = open.filter(b => b.risk >= 70).sort((a, b) => b.risk - a.risk);
  const watch = open.filter(b => b.risk >= 40 && b.risk < 70);

  if (!high.length && !watch.length) { el.classList.add("hidden"); return; }

  const urgent = high.length > 0;
  const list = urgent ? high : watch;
  const top = list[0];
  const names = list.map(b => `${esc(b.crop)} (${b.left} left)`).join(", ");

  el.className = "alert" + (urgent ? "" : " watch");
  el.innerHTML = `
    <div>
      <strong>${urgent ? "⚠ " + high.length + " batch" + (high.length > 1 ? "es need" : " needs") + " pickup soon"
                       : watch.length + " batch" + (watch.length > 1 ? "es" : "") + " to watch"}</strong>
      <span>${names}</span>
    </div>
    <button class="btn" onclick="declare('${esc(top.id)}')">Declare ${esc(top.crop)} now</button>`;
}

// Get the latest data and redraw the screen that is open
async function refresh() {
  if (!user) return;
  try {
    ({ batches, records } = await api("state"));
  } catch (e) {
    if (e.status === 401) location.reload();   // login has expired
    return;                        // server not reachable: keep the old screen
  }
  if (view === "dash") { renderCards(); renderAlert(); }
  if (view === "hist") renderHistory();
  if (view === "ngo") renderNgo();
}

// Run a change on the server, show any error, then redraw
async function act(fn) {
  try { return await fn(); }
  catch (e) { alert(e instanceof TypeError ? "Cannot reach the server. Nothing was saved." : e.message); }
  finally { await refresh(); }
}

function removeBatch(id) {
  if (!confirm(`Delete batch ${id}?`)) return;
  act(() => api("batches/" + id, "DELETE"));
}

function resetData() {
  if (!confirm("Delete your batches and history, and load sample data?")) return;
  act(() => api("reset", "POST"));
}

// ---------- History ----------
function renderHistory() {
  $("records").innerHTML = records.slice().reverse().map(r => {
    const next = STEPS[STEPS.indexOf(r.status) + 1];
    // Only the food bank can accept; the donor can cancel before that
    const active = STEPS.includes(r.status) && r.status !== "Delivered";
    return `
    <div class="card">
      <span class="badge">${esc(r.status)}</span>
      <h3>${esc(r.crop)} · ${esc(r.kg)} kg</h3>
      <p class="muted">${esc(r.loc)} → ${esc(r.ngo)}<br>Declared: ${new Date(r.at).toLocaleString()}</p>
      ${r.notes ? `<p class="muted">Notes: ${esc(r.notes)}</p>` : ""}
      ${r.rejected ? `<p class="muted">Rejected by: ${esc(r.rejected.join("; "))}</p>` : ""}
      ${active && r.status !== "Declared" ? `<button class="btn" onclick="setStatus(${r.id}, '${next}')">Mark ${next}</button>` : ""}
      ${active ? `<button class="btn light" onclick="setStatus(${r.id}, 'Cancelled')">Cancel</button>` : ""}
    </div>`;
  }).join("") || "<p>No pickups declared yet.</p>";
}

function setStatus(id, status) {
  act(async () => {
    const res = await api(`records/${id}/status`, "POST", { status });
    if (res.status === "Expired") alert("Shelf life is over. This pickup is marked Expired.");
  });
}

// ---------- Navigation and form ----------
function show(name) {
  view = name;
  ["login", "dash", "declare", "result", "hist", "ngo"].forEach(id => $(id).classList.toggle("hidden", id !== name));
  $("tabDash").classList.toggle("active", name === "dash");
  $("tabDeclare").classList.toggle("active", name === "declare");
  $("tabHist").classList.toggle("active", name === "hist");
  $("tabNgo").classList.toggle("active", name === "ngo");
  if (name === "ngo") renderNgo();
  if (name === "dash") { renderCards(); renderAlert(); }
  if (name === "hist") renderHistory();
}

function newDeclaration() {
  currentId = null;
  $("form").reset();
  show("declare");
}

function declare(id) {
  const b = withRisk(batches.find(x => x.id === id));
  currentId = id;
  ["crop", "qty", "loc", "temp", "hum"].forEach(f => $(f).value = f === "qty" ? b.kg : b[f]);
  $("age").value = Math.floor(b.age);
  $("notes").value = "";
  show("declare");
}

function formData() {
  return { crop: value("crop"), kg: Number(value("qty")), loc: value("loc"),
           temp: Number(value("temp")), hum: Number(value("hum")), age: Number(value("age")) };
}

async function addBatch() {
  const ok = await act(() => api("batches", "POST", formData()));
  if (!ok) return;                 // keep the form filled if saving failed
  $("form").reset();
  currentId = null;
  show("dash");
}

async function declarePickup() {
  const notes = value("notes");
  const res = await act(() => api("declare", "POST", { ...formData(), notes, batchId: currentId }));
  if (!res) return;
  const { match: m, risk, hoursLeft } = res;
  const text = (id, t) => $(id).textContent = t;

  text("rTitle", m.ok ? "Match found" : "No pickup arranged");
  text("rNgo",  m.ok ? m.best.name : m.reason);
  text("rDist", m.ok ? `Straight-line distance: ${m.km} km · ETA about ${m.eta} min · Sending ${m.sendKg} kg · Free space ${m.best.free} kg` : "");
  text("rSlot", `Spoilage risk ${risk}% · ${formatLeft(hoursLeft)} left` +
    (m.ok ? ` · Pickup: ${m.slot}` + (m.partial ? " · Partial pickup, the rest is saved as a new batch" : "") : ""));
  text("rNotes", notes ? `Notes: ${notes}` : "");
  currentId = null;
  $("form").reset();
  show("result");
}

$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (e.submitter && e.submitter.id === "saveBatch") addBatch();
  else declarePickup();
});

// ---------- Login ----------
$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const path = e.submitter && e.submitter.id === "register" ? "register" : "login";
  try {
    await api(path, "POST", { username: value("username"), password: $("password").value });
    await forgetSaved();
    location.reload();
  } catch (err) {
    alert(err instanceof TypeError ? "Cannot reach the server." : err.message);
  }
});

// Remove the offline copy of the data, so the next user cannot see it
async function forgetSaved() {
  if (!window.caches) return;
  for (const key of await caches.keys()) {
    const cache = await caches.open(key);
    await cache.delete("api/me");
    await cache.delete("api/state");
  }
}

async function logout() {
  try { await api("logout", "POST"); }
  catch { return alert("Cannot reach the server. You are still logged in."); }
  await forgetSaved();
  location.reload();
}

// Show the screens that belong to this user
async function start() {
  try { user = await api("me"); }
  catch { return show("login"); }

  document.querySelector("nav").classList.remove("hidden");
  $("logout").classList.remove("hidden");
  const isDonor = user.role === "donor";
  ["tabDash", "tabDeclare", "tabHist"].forEach(id => $(id).classList.toggle("hidden", !isDonor));
  $("tabNgo").classList.toggle("hidden", isDonor);
  $("ngoName").textContent = isDonor ? "" : user.ngo;

  show(isDonor ? "dash" : "ngo");
  await refresh();
  setInterval(refresh, 5000);       // shows changes made on other devices
}

// Online / offline indicator
function net() {
  $("net").textContent = navigator.onLine ? "Online" : "Offline mode";
}
window.addEventListener("online", net);
window.addEventListener("offline", net);

net();
// ngo.js loads after this file, so wait for the page to finish loading
window.addEventListener("DOMContentLoaded", start);