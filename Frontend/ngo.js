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
      ${expired ? "" : `<button class="btn" onclick="acceptRequest(${r.id})">Accept</button>`}
      <button class="btn light" onclick="rejectRequest(${r.id})">Reject</button>
    </div>`;
  }).join("") || "<p>No pending requests.</p>";
}

function acceptRequest(id) {
  setStatus(id, "Accepted");
}

// The server sends the request to the next food bank that has not rejected it
function rejectRequest(id) {
  act(async () => {
    const res = await api(`records/${id}/reject`, "POST");
    alert(res.ngo ? `Request sent to ${res.ngo}` : "No other food bank can take this in time.");
  });
}

$("ngoSelect").innerHTML = ngos.map(n => `<option>${esc(n.name)}</option>`).join("");
$("ngoSelect").addEventListener("change", renderNgo);