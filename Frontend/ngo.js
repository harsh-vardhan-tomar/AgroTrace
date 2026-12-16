// Food bank view: see requests sent to you, then accept or reject them
function renderNgo() {
  const mine = records.filter(r => r.ngo === $("ngoSelect").value && r.status === "Declared");
  $("requests").innerHTML = mine.map(r => {
    const hours = (r.expiresAt - Date.now()) / 3600000;
    const expired = hours <= 0;
    return `
    <div class="card ${expired || hours < 24 ? "high" : ""}">
      <span class="badge">${expired ? "Expired" : formatLeft(hours) + " left"}</span>
      <h3>${esc(r.crop)} · ${esc(r.kg)} kg</h3>
      <p class="muted">Pickup from ${esc(r.loc)}</p>
      ${r.notes ? `<p class="muted">Notes: ${esc(r.notes)}</p>` : ""}
      ${expired ? "" : `<button class="btn" onclick="acceptRequest(${r.at})">Accept</button>`}
      <button class="btn light" onclick="rejectRequest(${r.at})">Reject</button>
    </div>`;
  }).join("") || "<p>No pending requests.</p>";
}

function acceptRequest(at) {
  const r = records.find(x => x.at === at);
  if (Date.now() < r.expiresAt) r.status = "Accepted";
  save("records", records);
  renderNgo();
}

// Send the request to the next nearest food bank that has not rejected it
function rejectRequest(at) {
  const r = records.find(x => x.at === at);
  r.rejected = [...(r.rejected || []), r.ngo];

  const hours = Math.max(0, (r.expiresAt - Date.now()) / 3600000);
  const m = findMatch(r.kg, r.loc, 0, hours, r.rejected, usedCapacity(records));
  if (m.ok) {
    // The next food bank may have less space than the last one
    if (m.partial) {
      addRemainder(r, r.kg - m.sendKg);
      r.kg = m.sendKg;
    }
    r.ngo = m.best.name;
  }
  else r.status = "Unmatched";

  save("records", records);
  renderNgo();
  alert(m.ok ? `Request sent to ${m.best.name}` : "No other food bank can take this in time.");
}

$("ngoSelect").innerHTML = ngos.map(n => `<option>${esc(n.name)}</option>`).join("");
$("ngoSelect").addEventListener("change", renderNgo);