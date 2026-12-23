"use strict";

function clamp(value, max) {
  return Math.max(0, Math.min(value, max));
}

function draw() {
  const cols = (map.width - 1) / tile;
  const rows = (map.height - 1) / tile;
  left = clamp(x - Math.floor(cols / 2), size - cols);
  topRow = clamp(y - Math.floor(rows / 2), size - rows);
  position.textContent = `X ${x + 1}, Y ${y + 1} (grid ${size} × ${size})`;
  ctx.clearRect(0, 0, map.width, map.height);
  for (let i = 0; i <= cols; i++) ctx.fillRect(i * tile, 0, 1, map.height);
  for (let i = 0; i <= rows; i++) ctx.fillRect(0, i * tile, map.width, 1);
  ctx.fillRect((x - left) * tile + 1, (y - topRow) * tile + 1, tile - 1, tile - 1);
  const groups = new Map();
  for (const other of others) {
    if (other.x < left || other.x >= left + cols || other.y < topRow || other.y >= topRow + rows) continue;
    const id = other.y * size + other.x;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(other);
  }
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const group of groups.values()) {
    const first = group[0];
    const cx = (first.x - left + 0.5) * tile;
    const cy = (first.y - topRow + 0.5) * tile;
    const shared = first.x === x && first.y === y;
    ctx.fillStyle = shared ? "white" : "black";
    ctx.beginPath();
    ctx.arc(cx, cy, 11, 0, Math.PI * 2);
    ctx.fill();
    if (group.length > 1) {
      ctx.fillStyle = shared ? "black" : "white";
      ctx.fillText(group.length, cx, cy);
    }
  }
  ctx.restore();
  drawTerritory();
}

function resize() {
  if (game.hidden) return;
  const height = window.innerHeight - map.getBoundingClientRect().top - 16;
  const cells = pixels => Math.min(size, Math.max(1, Math.floor((pixels - 1) / tile)));
  map.width = cells(game.clientWidth) * tile + 1;
  map.height = cells(height) * tile + 1;
  draw();
}
