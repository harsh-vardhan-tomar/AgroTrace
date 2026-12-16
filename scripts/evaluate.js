// Compares AgroTrace's matching with two simple methods on the same simulated batches.
// Run:  node scripts/evaluate.js
const { CROPS, estimateRisk } = require("../Frontend/risk.js");
const { LOCATIONS, ngos, distanceKm, findMatch } = require("../Frontend/match.js");

const DAYS = 1000;              // number of simulated days
const BATCHES_PER_DAY = 20;     // food bank space is shared within one day

// Random numbers with a fixed seed, so every run gives the same result
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const data = seeded(42);
const between = (min, max) => min + data() * (max - min);
const pick = list => list[Math.floor(data() * list.length)];

const days = Array.from({ length: DAYS }, () => Array.from({ length: BATCHES_PER_DAY }, () => {
  const b = { crop: pick(Object.keys(CROPS)), loc: pick(Object.keys(LOCATIONS)),
              kg: Math.round(between(20, 400)), temp: between(10, 40), hum: between(40, 95), age: between(0, 72) };
  return { ...b, ...estimateRisk(b.crop, b.temp, b.hum, b.age) };
}));

// Each method returns the chosen food bank, or nothing
const random = seeded(7);
const withSpace = used => ngos.filter(n => n.capacity > (used[n.name] || 0));
const methods = {
  "AgroTrace (nearest with space)": (b, used) => findMatch(b.kg, b.loc, b.risk, b.hoursLeft, [], used).best,
  "Random food bank": (b, used) => { const list = withSpace(used); return list[Math.floor(random() * list.length)]; },
  "Most free space": (b, used) => withSpace(used)
    .sort((x, y) => (y.capacity - (used[y.name] || 0)) - (x.capacity - (used[x.name] || 0)))[0]
};

const results = Object.entries(methods).map(([name, choose]) => {
  let totalKg = 0, savedKg = 0, km = 0, minutes = 0, trips = 0;
  for (const day of days) {
    const used = {};
    for (const b of day) {
      if (b.hoursLeft <= 0) continue;        // already spoiled: no method may send it
      totalKg += b.kg;
      const ngo = choose(b, used);
      if (!ngo) continue;
      const distance = distanceKm(LOCATIONS[b.loc], ngo);
      const eta = distance * 3.5 + 10;       // same assumption as match.js
      if (eta / 60 >= b.hoursLeft) continue; // would spoil on the way
      const sent = Math.min(b.kg, ngo.capacity - (used[ngo.name] || 0));
      used[ngo.name] = (used[ngo.name] || 0) + sent;
      savedKg += sent; km += distance; minutes += eta; trips++;
    }
  }
  return { Method: name, "Food saved %": +(100 * savedKg / totalKg).toFixed(1),
           "Avg distance km": +(km / trips).toFixed(1), "Avg delivery min": +(minutes / trips).toFixed(1) };
});

console.log(`Simulated: ${DAYS} days, ${BATCHES_PER_DAY} batches per day`);
console.table(results);