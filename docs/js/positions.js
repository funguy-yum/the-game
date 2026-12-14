"use strict";

const pendingSteps = [];

function moved() {
  pendingSteps.push(y * size + x);
  draw();
  revision++;
  if (!timer) timer = setTimeout(savePosition, 400);
}

async function savePosition() {
  clearTimeout(timer);
  timer = null;
  if (!accessToken || saved === revision) return true;
  const token = accessToken;
  const steps = pendingSteps.slice(0, 60);
  const seq = saved + steps.length;
  const destination = steps.at(-1);
  const expected_life = life;
  const positionData = { px: destination % size, py: Math.floor(destination / size), seq, expected_life };
  try {
    const response = await fetch(rest + "rpc/save_position", {
      method: "POST", keepalive: true, signal: AbortSignal.timeout(10000),
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ ...positionData, steps })
    });
    if (response.status === 409 && token === accessToken && expected_life === life && saved < seq) {
      leaveGame("Position out of sync. Log in again to resume from your saved square.");
      return false;
    }
    if (!response.ok) throw new Error();
    if (token === accessToken && life === expected_life) {
      if (seq > saved) pendingSteps.splice(0, seq - saved);
      saved = Math.max(saved, seq);
      if (saved < revision && steps.length === 60) return savePosition();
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
