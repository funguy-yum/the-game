"use strict";

const tileSizes = [16, 24, 32, 40, 48];
const viewRadii = [10, 7, 5, 4, 3];
const zoomOut = document.getElementById("zoomOut");
const zoomIn = document.getElementById("zoomIn");
const zoomLevel = document.getElementById("zoomLevel");
let zoomIndex = 2;
let tile = tileSizes[zoomIndex];
let cells = viewRadii[zoomIndex] * 2 + 1;

function changeZoom(delta) {
  zoomIndex = clamp(zoomIndex + delta, tileSizes.length - 1);
  zoomOut.disabled = zoomIndex === 0;
  zoomIn.disabled = zoomIndex === tileSizes.length - 1;
  zoomLevel.textContent = (tileSizes[zoomIndex] / tileSizes[2] * 100) + "%";
  resize();
  refreshTerritory();
}

zoomOut.addEventListener("click", () => changeZoom(-1));
zoomIn.addEventListener("click", () => changeZoom(1));

function clamp(value, max) {
  return Math.max(0, Math.min(value, max));
}

function draw() {
  const radius = (cells - 1) / 2;
  left = x - radius;
  topRow = y - radius;
  if (map.width !== cells * tile + 1) map.width = cells * tile + 1;
  if (map.height !== cells * tile + 1) map.height = cells * tile + 1;
  position.textContent = `X ${x + 1}, Y ${y + 1} (grid ${size} × ${size})`;
  ctx.clearRect(0, 0, map.width, map.height);
  // Leave the area outside the world blank so the player stays centered.
  const startCol = Math.max(0, -left);
  const startRow = Math.max(0, -topRow);
  const endCol = Math.min(cells, size - left);
  const endRow = Math.min(cells, size - topRow);
  for (let i = startCol; i <= endCol; i++) ctx.fillRect(i * tile, startRow * tile, 1, (endRow - startRow) * tile + 1);
  for (let i = startRow; i <= endRow; i++) ctx.fillRect(startCol * tile, i * tile, (endCol - startCol) * tile + 1, 1);
  ctx.fillRect((x - left) * tile + 1, (y - topRow) * tile + 1, tile - 1, tile - 1);
  const groups = new Map();
  for (const other of others) {
    if (other.x < left || other.x >= left + cells || other.y < topRow || other.y >= topRow + cells) continue;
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
    ctx.arc(cx, cy, tile * 11 / 32, 0, Math.PI * 2);
    ctx.fill();
    if (group.length > 1) {
      ctx.fillStyle = shared ? "black" : "white";
      ctx.fillText(group.length, cx, cy, tile * 0.6);
    }
  }
  ctx.restore();
  drawTerritory();
}

function resize() {
  if (game.hidden) return;
  const height = window.innerHeight - map.getBoundingClientRect().top - 16;
  cells = viewRadii[zoomIndex] * 2 + 1;
  const available = Math.min(game.clientWidth, height);
  tile = Math.max(1, Math.min(tileSizes[zoomIndex], Math.floor((available - 1) / cells)));
  draw();
}
