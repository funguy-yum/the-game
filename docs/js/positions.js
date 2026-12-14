"use strict";

function moved() {
  draw();
  revision++;
  if (!timer) timer = setTimeout(savePosition, 400);
}

async function savePosition() {
  clearTimeout(timer);
  timer = null;
  if (!accessToken || saved === revision) return true;
  const token = accessToken;
  const seq = revision;
  const expected_life = life;
  try {
    const response = await fetch(rest + "rpc/save_position", {
      method: "POST", keepalive: true, signal: AbortSignal.timeout(10000),
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ px: x, py: y, seq, expected_life })
    });
    if (!response.ok) throw new Error();
    if (token === accessToken && life === expected_life) {
      saved = Math.max(saved, seq);
      saveStatus.textContent = "";
    }
    return true;
  } catch {
    if (token !== accessToken || life !== expected_life || saved >= seq) return true;
    saveStatus.textContent = "Position not saved. Retrying…";
    if (!timer) timer = setTimeout(savePosition, 3000);
    return false;
  }
}

window.addEventListener("pagehide", savePosition);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) savePosition();
});
