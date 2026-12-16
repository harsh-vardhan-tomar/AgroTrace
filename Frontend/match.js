// Approximate coordinates. Verify each one on a map before real use.
const LOCATIONS = {
  "Azadpur Mandi":      { lat: 28.713, lon: 77.175 },
  "Ghazipur Mandi":     { lat: 28.625, lon: 77.327 },
  "Okhla Mandi":        { lat: 28.552, lon: 77.273 },
  "Sonipat Cold Store": { lat: 28.995, lon: 77.019 }
};

// Sample food banks: capacity and position are placeholders, not the organisations' real data
const ngos = [
  { name: "Robin Hood Army, Delhi",     capacity: 300,  lat: 28.632, lon: 77.219 },
  { name: "Feeding India, Gurugram",    capacity: 600,  lat: 28.459, lon: 77.027 },
  { name: "Goonj Food Bank, Noida",     capacity: 1000, lat: 28.570, lon: 77.321 },
  { name: "Akshaya Patra, Vasant Kunj", capacity: 2000, lat: 28.520, lon: 77.159 }
];

// Straight-line distance in km (haversine formula). Road distance will be longer.
function distanceKm(a, b) {
  const rad = d => d * Math.PI / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
            Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

// Space already taken: kg of pickups that are not finished yet, for each food bank
function usedCapacity(records) {
  const used = {};
  for (const r of records)
    if (["Declared", "Accepted", "Picked up"].includes(r.status))
      used[r.ngo] = (used[r.ngo] || 0) + r.kg;
  return used;
}

// Returns { ok: false, reason } or { ok: true, best, km, eta, slot, partial, sendKg }
function findMatch(kg, loc, risk, hoursLeft, exclude = [], used = {}) {
  if (hoursLeft <= 0)
    return { ok: false, reason: "Estimated shelf life is over. Do not send this to a food bank." };

  // Only NGOs that can take the full quantity; if none can, use the biggest one
  const available = ngos
    .filter(n => !exclude.includes(n.name))
    .map(n => ({ ...n, free: n.capacity - (used[n.name] || 0) }))
    .filter(n => n.free > 0);
  if (!available.length) return { ok: false, reason: "No food bank is available." };

  let options = available.filter(n => n.free >= kg);
  if (!options.length) options = [available.reduce((a, b) => (b.free > a.free ? b : a))];

  const ranked = options
    .map(n => ({ ...n, km: distanceKm(LOCATIONS[loc], n) }))
    .sort((a, b) => a.km - b.km);

  const best = ranked[0];
  const km = Math.round(best.km * 10) / 10;
  const eta = Math.round(best.km * 3.5 + 10); // minutes; rough assumption
  if (eta / 60 >= hoursLeft)
    return { ok: false, reason: "The food would spoil before it reaches the nearest suitable food bank." };

  const slot = risk >= 70 ? (hoursLeft < 1 ? "Immediately (urgent)" : "Today, within 1 hour (urgent)")
             : risk >= 40 ? "Today, within 4 hours"
             : "Tomorrow, any time";
  return { ok: true, best, km, eta, slot, partial: kg > best.free, sendKg: Math.min(kg, best.free) };
}

if (typeof module !== "undefined") module.exports = { LOCATIONS, ngos, distanceKm, usedCapacity, findMatch };