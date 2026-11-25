// Sample data (later this will come from the backend)
const batches = [
  { id: "B-101", crop: "Tomatoes", kg: 120, loc: "Azadpur Mandi",      temp: 31, hum: 62, age: 12 },
  { id: "B-102", crop: "Spinach",  kg: 45,  loc: "Ghazipur Mandi",     temp: 12, hum: 88, age: 12 },
  { id: "B-103", crop: "Potatoes", kg: 800, loc: "Sonipat Cold Store", temp: 8,  hum: 90, age: 240 },
  { id: "B-104", crop: "Bananas",  kg: 200, loc: "Okhla Mandi",        temp: 29, hum: 70, age: 24 }
];

// Risk and time left are calculated (see risk.js), not typed in
batches.forEach(b => {
  const r = estimateRisk(b.crop, b.temp, b.hum, b.age);
  b.risk = r.risk;
  b.hoursLeft = r.hoursLeft;
  b.left = formatLeft(r.hoursLeft);
});

function level(r) { return r >= 70 ? "high" : r >= 40 ? "medium" : ""; }
function label(r) { return r >= 100 ? "Expired" : r >= 70 ? "High risk" : r >= 40 ? "Watch" : "Safe"; }

function renderCards() {
  document.getElementById("cards").innerHTML = batches.map(b => `
    <div class="card ${level(b.risk)}">
      <span class="badge">${label(b.risk)}</span>
      <h3>${b.crop}</h3>
      <p class="muted">${b.id} · ${b.kg} kg · ${b.loc}</p>
      <div class="bar"><div style="width:${b.risk}%"></div></div>
      <div class="small"><span>Spoilage risk ${b.risk}%</span><span>${b.left} left</span></div>
      <div class="small"><span>🌡 ${b.temp}°C</span><span>💧 ${b.hum}%</span></div>
      <button class="btn" onclick="declare('${b.id}')" ${b.hoursLeft <= 0 ? "disabled" : ""}>Declare surplus</button>
    </div>`).join("");
}

// Banner at the top: red if any batch is high risk, amber if only "Watch" batches
function renderAlert() {
  const el = document.getElementById("alert");
  const high  = batches.filter(b => b.risk >= 70 && b.hoursLeft > 0).sort((a, b) => b.risk - a.risk);
  const watch = batches.filter(b => b.risk >= 40 && b.risk < 70);

  if (!high.length && !watch.length) { el.classList.add("hidden"); return; }

  const urgent = high.length > 0;
  const list = urgent ? high : watch;
  const top = list[0];
  const names = list.map(b => `${b.crop} (${b.left} left)`).join(", ");

  el.className = "alert" + (urgent ? "" : " watch");
  el.innerHTML = `
    <div>
      <strong>${urgent ? "⚠ " + high.length + " batch" + (high.length > 1 ? "es need" : " needs") + " pickup soon"
                       : watch.length + " batch" + (watch.length > 1 ? "es" : "") + " to watch"}</strong>
      <span>${names}</span>
    </div>
    <button class="btn" onclick="declare('${top.id}')">Declare ${top.crop} now</button>`;
}

function show(name) {
  ["dash", "declare", "result"].forEach(id =>
    document.getElementById(id).classList.toggle("hidden", id !== name));
  document.getElementById("tabDash").classList.toggle("active", name === "dash");
  document.getElementById("tabDeclare").classList.toggle("active", name === "declare");
}

function declare(id) {
  const b = batches.find(x => x.id === id);
  document.getElementById("crop").value = b.crop;
  document.getElementById("qty").value = b.kg;
  document.getElementById("loc").value = b.loc;
  document.getElementById("temp").value = b.temp;
  document.getElementById("hum").value = b.hum;
  document.getElementById("age").value = b.age;
  document.getElementById("notes").value = "";
  show("declare");
}

document.getElementById("form").addEventListener("submit", e => {
  e.preventDefault();
  const value = id => document.getElementById(id).value.trim();
  const text  = (id, t) => document.getElementById(id).textContent = t;

  // Risk of THIS surplus, from what was entered in the form
  const r = estimateRisk(value("crop"), Number(value("temp")), Number(value("hum")), Number(value("age")));

  // Later: fetch("/api/match", ...)
  const m = findMatch(Number(value("qty")), value("loc"), r.risk, r.hoursLeft);

  text("rTitle", m.ok ? "Match found" : "No pickup arranged");
  text("rNgo",  m.ok ? m.best.name : m.reason);
  text("rDist", m.ok ? `Straight-line distance: ${m.km} km · ETA about ${m.eta} min · Capacity ${m.best.capacity} kg` : "");
  text("rSlot", `Spoilage risk ${r.risk}% · ${formatLeft(r.hoursLeft)} left` +
    (m.ok ? ` · Pickup: ${m.slot}` + (m.partial ? " · Partial pickup only, split the rest" : "") : ""));
  text("rNotes", value("notes") ? `Notes: ${value("notes")}` : "");
  show("result");
});

// Online / offline indicator
function net() {
  document.getElementById("net").textContent = navigator.onLine ? "Online" : "Offline mode";
}
window.addEventListener("online", net);
window.addEventListener("offline", net);

net();
renderCards();
renderAlert();