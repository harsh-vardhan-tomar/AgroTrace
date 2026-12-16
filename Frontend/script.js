// harvestedAt is stored as a time, so risk keeps rising as hours pass
const hoursAgo = h => Date.now() - h * 3600000;

function sampleBatches() {
  return [
    { id: "B-101", crop: "Tomatoes", kg: 120, loc: "Azadpur Mandi",      temp: 31, hum: 62, harvestedAt: hoursAgo(12) },
    { id: "B-102", crop: "Spinach",  kg: 45,  loc: "Ghazipur Mandi",     temp: 12, hum: 88, harvestedAt: hoursAgo(12) },
    { id: "B-103", crop: "Potatoes", kg: 800, loc: "Sonipat Cold Store", temp: 8,  hum: 90, harvestedAt: hoursAgo(240) },
    { id: "B-104", crop: "Bananas",  kg: 200, loc: "Okhla Mandi",        temp: 29, hum: 70, harvestedAt: hoursAgo(24) }
  ];
}

let batches = load("batches", sampleBatches());
let records = load("records", []);   // declared pickups
let currentId = null;                // batch being declared, if opened from a card
save("batches", batches);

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

function removeBatch(id) {
  if (!confirm(`Delete batch ${id}?`)) return;
  batches = batches.filter(b => b.id !== id);
  save("batches", batches);
  show("dash");
}

function resetData() {
  if (!confirm("Delete all batches and history, and load sample data?")) return;
  batches = sampleBatches();
  records = [];
  save("batches", batches);
  save("records", records);
  show("dash");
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
      ${active && r.status !== "Declared" ? `<button class="btn" onclick="setStatus(${r.at}, '${next}')">Mark ${next}</button>` : ""}
      ${active ? `<button class="btn light" onclick="setStatus(${r.at}, 'Cancelled')">Cancel</button>` : ""}
    </div>`;
  }).join("") || "<p>No pickups declared yet.</p>";
}

function setStatus(at, status) {
  const r = records.find(x => x.at === at);
  // Expired food must not be picked up or delivered
  if (status !== "Cancelled" && Date.now() >= r.expiresAt) {
    status = "Expired";
    alert("Shelf life is over. This pickup is marked Expired.");
  }
  r.status = status;
  save("records", records);
  renderHistory();
}

// ---------- Navigation and form ----------
function show(name) {
  ["dash", "declare", "result", "hist", "ngo"].forEach(id => $(id).classList.toggle("hidden", id !== name));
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

function nextId() {
  return "B-" + (Math.max(100, ...batches.map(b => Number(b.id.slice(2)))) + 1);
}

// Keep the quantity that could not be sent as a new batch, so it is not lost
function addRemainder({ crop, loc, temp, hum, harvestedAt }, kg) {
  batches.push({ id: nextId(), crop, kg, loc, temp, hum, harvestedAt });
  save("batches", batches);
}

function addBatch() {
  const { age, ...f } = formData();
  batches.push({ id: nextId(), ...f, harvestedAt: hoursAgo(age) });
  save("batches", batches);
  $("form").reset();
  currentId = null;
  show("dash");
}

function declarePickup() {
  const f = formData();
  const r = estimateRisk(f.crop, f.temp, f.hum, f.age);
  const m = findMatch(f.kg, f.loc, r.risk, r.hoursLeft, [], usedCapacity(records));
  const notes = value("notes");
  const text = (id, t) => $(id).textContent = t;

  if (m.ok) {
    // Link to the batch only if the crop was not changed in the form
    const batch = batches.find(b => b.id === currentId && b.crop === f.crop);
    const source = { crop: f.crop, loc: f.loc, temp: f.temp, hum: f.hum,
                     harvestedAt: batch ? batch.harvestedAt : hoursAgo(f.age) };
    // The batch keeps only what is being sent; the rest becomes a new batch
    const total = batch ? Math.max(batch.kg, f.kg) : f.kg;
    if (batch) batch.kg = m.sendKg;
    if (total > m.sendKg) addRemainder(source, total - m.sendKg);
    save("batches", batches);

    records.push({ at: Date.now(), batchId: batch ? batch.id : null, ...source, kg: m.sendKg,
                   ngo: m.best.name, notes, status: "Declared",
                   expiresAt: Date.now() + r.hoursLeft * 3600000 });
    save("records", records);
  }

  text("rTitle", m.ok ? "Match found" : "No pickup arranged");
  text("rNgo",  m.ok ? m.best.name : m.reason);
  text("rDist", m.ok ? `Straight-line distance: ${m.km} km · ETA about ${m.eta} min · Sending ${m.sendKg} kg · Free space ${m.best.free} kg` : "");
  text("rSlot", `Spoilage risk ${r.risk}% · ${formatLeft(r.hoursLeft)} left` +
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

// Online / offline indicator
function net() {
  $("net").textContent = navigator.onLine ? "Online" : "Offline mode";
}
window.addEventListener("online", net);
window.addEventListener("offline", net);

net();
show("dash");