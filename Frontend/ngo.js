// Food bank view: see requests sent to you, then accept or reject them
function renderNgo() {
  const mine = records.filter(r => r.status === "Declared");
  const pending = mine.map(r => {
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

  // Requests already answered, newest first
  const history = records.filter(r => r.status !== "Declared").reverse().map(r => `
    <div class="card">
      <span class="badge">${esc(r.status)}</span>
      <h3>${esc(r.crop)} · ${esc(r.kg)} kg</h3>
      <p class="muted">Pickup from ${esc(r.loc)}<br>Declared: ${new Date(r.at).toLocaleString()}</p>
      ${r.notes ? `<p class="muted">Notes: ${esc(r.notes)}</p>` : ""}
    </div>`).join("") || "<p>Nothing yet.</p>";

  // "grid-column: 1 / -1" makes a heading take the full row
  const heading = text => `<h3 style="grid-column: 1 / -1; margin: 0">${text}</h3>`;
  $("requests").innerHTML = heading("Pending requests") + pending + heading("History") + history;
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