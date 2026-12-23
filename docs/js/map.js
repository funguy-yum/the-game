"use strict";

const squarePalette = document.getElementById("squarePalette");
const squareColors = ["Black", "Crimson", "DarkOrange", "SeaGreen", "Teal", "RoyalBlue", "Purple", "DeepPink"];
let squareColor = "Black";

function loadSquareColor(name, remote) {
  const key = "squareColor:" + name.toLowerCase();
  const status = document.getElementById("colorStatus");
  status.textContent = "";
  squarePalette.disabled = false;
  squareColor = squareColors.includes(remote) ? remote : "Black";

  async function publish(color) {
    const token = accessToken;
    const previous = squareColor;
    squareColor = color;
    squarePalette.disabled = true;
    status.textContent = "Saving…";
    draw();
    try {
      const response = await fetch(authUrl + "/user", {
        method: "PUT", signal: AbortSignal.timeout(10000),
        headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ data: { square_color: color } })
      });
      if (!response.ok) throw new Error();
      if (token !== accessToken) return;
      status.textContent = "";
      try { localStorage.removeItem(key); } catch { /* Storage may be disabled. */ }
    } catch {
      if (token !== accessToken) return;
      squareColor = previous;
      squarePalette.querySelector("input[value=" + previous + "]").checked = true;
      status.textContent = "Color not saved. Choose again.";
      draw();
    } finally {
      if (token === accessToken) squarePalette.disabled = false;
    }
  }

  squarePalette.querySelectorAll("input").forEach(input => input.remove());
  for (const color of squareColors) {
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "squareColor";
    input.value = color;
    input.title = color.replace(/([a-z])([A-Z])/g, "$1 $2");
    input.setAttribute("aria-label", input.title);
    input.style.backgroundColor = color;
    input.checked = color === squareColor;
    input.addEventListener("change", () => publish(color));
    squarePalette.append(input);
  }
  if (!remote) {
    let local;
    try { local = localStorage.getItem(key); } catch { /* Storage may be disabled. */ }
    if (squareColors.includes(local)) {
      squarePalette.querySelector("input[value=" + local + "]").checked = true;
      publish(local);
    }
  }
}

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
  ctx.save();
  ctx.fillStyle = squareColor;
  ctx.fillRect((x - left) * tile + 1, (y - topRow) * tile + 1, tile - 1, tile - 1);
  ctx.restore();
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
    const slice = Math.PI * 2 / group.length;
    group.forEach((person, i) => {
      ctx.fillStyle = squareColors.includes(person.square_color) ? person.square_color : "Black";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 11, i * slice, (i + 1) * slice);
      ctx.fill();
    });
    if (shared) {
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (group.length > 1) {
      ctx.fillStyle = "white";
      ctx.strokeStyle = "black";
      ctx.lineWidth = 3;
      ctx.strokeText(group.length, cx, cy);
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
