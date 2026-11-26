// Saves data in this browser (localStorage). A backend will replace this later.
function load(key, fallback) {
  try {
    const data = JSON.parse(localStorage.getItem("agrotrace." + key));
    return Array.isArray(data) ? data : fallback;
  } catch { return fallback; }
}

function save(key, data) {
  try { localStorage.setItem("agrotrace." + key, JSON.stringify(data)); }
  catch { alert("Could not save. Data will be lost when the page is closed."); }
}