// Spoilage-risk estimate from crop, temperature, humidity and hours since harvest.
//
// Storage figures: FAO, Table 5 (Cantwell 1999; Sargent et al. 2000; McGregor 1987)
// https://www.fao.org/4/y4893e/y4893e06.htm
// The LOWER end of each published storage life is used, to stay cautious.
const CROPS = {
  Tomatoes: { days: 8,   tMin: 8,   tMax: 10, rhMin: 90 }, // red tomato
  Spinach:  { days: 10,  tMin: 0,   tMax: 0,  rhMin: 95 },
  Potatoes: { days: 150, tMin: 4.5, tMax: 13, rhMin: 90 }, // late-crop potato
  Bananas:  { days: 7,   tMin: 13,  tMax: 15, rhMin: 90 }
};

// ASSUMPTIONS (not from the FAO table). Tune and validate these against real data.
const Q10 = 2.5;              // spoilage speeds up 2.5x for every 10 °C above ideal
const DRY_PENALTY = 0.02;     // +2% spoilage speed per humidity point below ideal
const COLD_PENALTY = 1.5;     // 1.5x speed below ideal range (chilling or freezing damage)
const HALF_RISK_HOURS = 72;   // 72 hours of life left = risk 50

function estimateRisk(crop, temp, hum, ageHours) {
  const c = CROPS[crop];
  if (!c) throw new Error("Unknown crop: " + crop);

  let rate = 1;
  if (temp > c.tMax) rate = Math.pow(Q10, (temp - c.tMax) / 10);
  else if (temp < c.tMin) rate = COLD_PENALTY;
  if (hum < c.rhMin) rate *= 1 + (c.rhMin - hum) * DRY_PENALTY;

  // Simplification: assumes the batch has been at these conditions since harvest
  const hoursLeft = Math.max(0, (c.days * 24 - ageHours * rate) / rate);
  const risk = Math.round(100 * HALF_RISK_HOURS / (HALF_RISK_HOURS + hoursLeft));

  return { risk, hoursLeft };
}

function formatLeft(hours) {
  if (hours <= 0) return "0 hrs";
  if (hours < 48) return `${Math.max(1, Math.floor(hours))} hrs`;
  return `${Math.floor(hours / 24)} days`;
}

if (typeof module !== "undefined") module.exports = { CROPS, estimateRisk, formatLeft };