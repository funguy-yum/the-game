"use strict";

const directions = {
  arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0]
};

window.addEventListener("keydown", event => {
  if (event.target instanceof HTMLInputElement) return;
  if (game.hidden || document.querySelector("dialog[open]") || logoutButton.disabled || event.ctrlKey || event.metaKey || event.altKey) return;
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

// Temporary local testing tool. Remove with the testTeleport form.
if (location.protocol === "file:" || ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) {
  const teleport = document.getElementById("testTeleport");
  teleport.hidden = false;
  teleport.addEventListener("submit", event => {
    event.preventDefault();
    if (game.hidden || logoutButton.disabled || !accessToken) return;
    const col = teleport.elements.col.valueAsNumber;
    const row = teleport.elements.row.valueAsNumber;
    if (![col, row].every(n => Number.isInteger(n) && n >= 1 && n <= size)) return;
    x = col - 1;
    y = row - 1;
    teleport.reset();
    document.activeElement?.blur();
    moved();
    savePosition();
    refreshTerritory();
  });
}
