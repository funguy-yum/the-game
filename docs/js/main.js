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
  if (game.hidden || document.querySelector("dialog[open]") || logoutButton.disabled) return;
  if (event.offsetX < 0 || event.offsetY < 0 || event.offsetX >= map.width - 1 || event.offsetY >= map.height - 1) return;
  const col = left + Math.floor(event.offsetX / tile);
  const row = topRow + Math.floor(event.offsetY / tile);
  if (col < 0 || row < 0 || col >= size || row >= size) return;
  selectedSquare = { col, row };
  showSquareInfo();
  inspected = others.filter(person => person.x === col && person.y === row).map(person => person.name);
  if (col === x && row === y) inspected.unshift(player.textContent);
  if (inspected.length) {
    profileSquare.textContent = squareInfo.textContent;
    renderProfile();
    profile.showModal();
    return;
  }
  if (Math.max(Math.abs(col - x), Math.abs(row - y)) === 1) {
    x = col;
    y = row;
    moved();
  }
});

window.addEventListener("resize", resize);
