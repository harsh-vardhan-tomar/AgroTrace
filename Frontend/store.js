// Talks to the backend. Data is saved in the database on the server.
async function api(path, method = "GET", body) {
  const res = await fetch("api/" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || "Server error"), { status: res.status });
  return data;
}