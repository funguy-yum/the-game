"use strict";

const tileSizes = [16, 24, 32, 40, 48];
const viewRadius = 25;
const zoomOut = document.getElementById("zoomOut");
const zoomIn = document.getElementById("zoomIn");
const zoomLevel = document.getElementById("zoomLevel");
let zoomIndex = 2;
let tile = tileSizes[zoomIndex];
let maxCols = 1;
let maxRows = 1;

function changeZoom(delta) {
  zoomIndex = clamp(zoomIndex + delta, tileSizes.length - 1);
  tile = tileSizes[zoomIndex];
  zoomOut.disabled = zoomIndex === 0;
  zoomIn.disabled = zoomIndex === tileSizes.length - 1;
  zoomLevel.textContent = (tile / tileSizes[2] * 100) + "%";
  resize();
  refreshTerritory();
}

zoomOut.addEventListener("click", () => changeZoom(-1));
zoomIn.addEventListener("click", () => changeZoom(1));

function clamp(value, max) {
  return Math.max(0, Math.min(value, max));
}

// Near a world edge, shrink the viewport instead of revealing distant tiles.
function visibleCells(center, capacity) {
  return Math.min(capacity, Math.min(size - 1, center + viewRadius) - Math.max(0, center - viewRadius) + 1);
}

function draw() {
  const cols = visibleCells(x, maxCols);
  const rows = visibleCells(y, maxRows);
  left = clamp(x - Math.floor(cols / 2), size - cols);
  topRow = clamp(y - Math.floor(rows / 2), size - rows);
  if (map.width !== cols * tile + 1) map.width = cols * tile + 1;
  if (map.height !== rows * tile + 1) map.height = rows * tile + 1;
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
  const cells = pixels => Math.min(size, Math.max(1, Math.floor((pixels - 1) / tile)));
  maxCols = cells(game.clientWidth);
  maxRows = cells(height);
  draw();
}
