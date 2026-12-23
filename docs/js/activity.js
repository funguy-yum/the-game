"use strict";

// Count player input, not automatic map refreshes or actions by other players.
let activityTimer;
let lastSent = 0;
const activityStatus = document.getElementById("activityStatus");

async function recordActivity() {
  clearTimeout(activityTimer);
  activityTimer = null;
  if (!accessToken) return;
  const token = accessToken;
  lastSent = Date.now();
  try {
    const result = await fetch(rest + "rpc/record_activity", {
      method: "POST", headers: { apikey, Authorization: "Bearer " + token },
      keepalive: true, signal: AbortSignal.timeout(10000)
    });
    if (!result.ok) throw new Error();
    if (token === accessToken) activityStatus.textContent = "";
  } catch {
    if (token !== accessToken) return;
    activityStatus.textContent = "Activity could not be saved. Reconnect or log in again.";
    lastSent = 0;
  }
}

function queueActivity(event) {
  if (!event.isTrusted || !accessToken || activityTimer) return;
  const delay = Math.max(0, lastSent + 30000 - Date.now());
  activityTimer = setTimeout(recordActivity, delay);
}

function flushActivity() {
  if (activityTimer) recordActivity();
}

game.addEventListener("click", queueActivity, true);
window.addEventListener("keydown", queueActivity);
window.addEventListener("pagehide", flushActivity);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) flushActivity();
});
