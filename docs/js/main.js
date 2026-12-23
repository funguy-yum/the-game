"use strict";

const directions = {
  arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0]
};

window.addEventListener("keydown", event => {
  if (event.target instanceof HTMLInputElement) return;
  if (game.hidden || teleporting || document.querySelector("dialog[open]") || logoutButton.disabled || event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (!Object.hasOwn(directions, key)) return;
  event.preventDefault();
  const [dx, dy] = directions[key];
  x = clamp(x + dx, size - 1);
  y = clamp(y + dy, size - 1);
  moved();
});

map.addEventListener("click", event => {
  if (game.hidden || logoutButton.disabled) return;
  if (event.offsetX >= map.width - 1 || event.offsetY >= map.height - 1) return;
  const col = left + Math.floor(event.offsetX / tile);
  const row = topRow + Math.floor(event.offsetY / tile);
  inspected = others.filter(person => person.x === col && person.y === row).map(person => person.name);
  if (col === x && row === y) inspected.unshift(player.textContent);
  if (inspected.length) {
    renderProfile();
    profile.showModal();
  }
});

window.addEventListener("resize", resize);

const teleport = document.getElementById("testTeleport");
let teleporting = false;
const localTest = location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
teleport.addEventListener("submit", async event => {
  event.preventDefault();
  if (game.hidden || teleport.hidden || teleporting || logoutButton.disabled || !accessToken) return;
  const col = teleport.elements.col.valueAsNumber;
  const row = teleport.elements.row.valueAsNumber;
  if (![col, row].every(n => Number.isInteger(n) && n >= 1 && n <= size)) return;
  const token = accessToken;
  const expected_life = life;
  teleporting = true;
  logoutButton.disabled = true;
  teleport.querySelector("button").disabled = true;
  try {
    if (!await savePosition() || token !== accessToken || life !== expected_life) return;
    const response = await fetch(rest + "rpc/test_teleport", {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ px: col - 1, py: row - 1, expected_life })
    });
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (token !== accessToken || life !== expected_life) return;
    x = result.x;
    y = result.y;
    saved = revision = result.revision;
    teleport.reset();
    document.activeElement?.blur();
    saveStatus.textContent = "";
    draw();
    refreshTerritory();
  } catch {
    if (token === accessToken) saveStatus.textContent = "Teleport not confirmed. Log in again to check your position.";
  } finally {
    if (token === accessToken) {
      teleporting = false;
      logoutButton.disabled = false;
      teleport.querySelector("button").disabled = false;
    }
  }
});
