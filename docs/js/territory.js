"use strict";

const claim = document.getElementById("claim");
const takeTile = document.getElementById("takeTile");
const loginReport = document.getElementById("loginReport");

let pendingDeath = null;
let pendingLosses = [];

function queueDeath(position) {
  if (position?.last_death && position.life > position.seen_life) pendingDeath = position;
}

async function showLoginReport(last) {
  const token = accessToken;
  queueDeath(last);
  try {
    const losses = await territoryRpc("loss_report", {ack:null});
    if (token !== accessToken) return;
    pendingLosses = losses;
  } catch {
    if (token !== accessToken) return;
    claimStatus.textContent = "Could not check territory losses.";
  }
  displayReport();
}

function displayReport() {
  if (!accessToken || document.hidden || loginReport.open || (!pendingDeath && !pendingLosses.length)) return;
  const death = pendingDeath?.last_death;
  const report = document.getElementById("deathReport");
  report.hidden = !death;
  report.textContent = death ? "Last death: You were killed by " + (death.killer ?? "an unknown player")
    + " at X " + (death.x + 1) + ", Y " + (death.y + 1) + "." : "";
  const summary = document.getElementById("lossSummary");
  const list = document.getElementById("lossList");
  summary.hidden = list.hidden = !pendingLosses.length;
  summary.textContent = pendingLosses.length ? "Territory taken since your last report:" : "";
  list.replaceChildren(...pendingLosses.map(loss => {
    const item = document.createElement("li");
    item.textContent = loss.name + " took X " + (loss.x + 1) + ", Y " + (loss.y + 1);
    return item;
  }));
  loginReport.showModal();
  const token = accessToken;
  const requests = [];
  if (death) requests.push(territoryRpc("ack_death", {shown_life:pendingDeath.life}));
  if (pendingLosses.length) requests.push(territoryRpc("loss_report", {ack:pendingLosses.at(-1).id}));
  pendingDeath = null;
  pendingLosses = [];
  Promise.all(requests).catch(() => {
    if (token === accessToken) claimStatus.textContent = "Could not mark report as seen. It may appear again.";
  });
}
loginReport.addEventListener("close", displayReport);
document.addEventListener("visibilitychange", displayReport);

const owner = document.getElementById("owner");
const ranking = document.getElementById("ranking");
const claimStatus = document.getElementById("claimStatus");
let territory = new Map();
let territoryTimer, territoryRequest = 0, claiming = false;
let totalOwned = 0;
let playerTotals = null;
const squareInfo = document.getElementById("squareInfo");
const profileSquare = document.getElementById("profileSquare");
const squareHint = squareInfo.textContent;
let selectedSquare = null;
let territoryBounds = null;
let territoryUnavailable = false;

profile.addEventListener("close", () => { profileSquare.textContent = ""; });

function showSquareInfo() {
  if (!selectedSquare) return;
  const { col, row } = selectedSquare;
  const bounds = territoryBounds;
  let status = territoryUnavailable ? "Owner unavailable" : "Checking owner…";
  if (bounds && col >= bounds.l && col <= bounds.r && row >= bounds.t && row <= bounds.b) {
    const name = territory.get(row * size + col);
    status = name ? "Owned by " + name : "Unclaimed";
  }
  squareInfo.textContent = "X " + (col + 1) + ", Y " + (row + 1) + " · " + status;
  if (profileSquare.textContent) profileSquare.textContent = squareInfo.textContent;
}

function resetTerritory() {
  resetAlliance();
  clearTimeout(territoryTimer);
  territoryRequest++;
  territory.clear();
  territoryBounds = selectedSquare = null;
  territoryUnavailable = false;
  squareInfo.textContent = squareHint;
  profileSquare.textContent = "";
  totalOwned = 0;
  playerTotals = null;
  claiming = false;
  ranking.replaceChildren();
  claimStatus.textContent = owner.textContent = "";
}

function drawTerritory() {
  ctx.save();
  const marker = Math.round(tile * 9 / 32);
  for (const [id, name] of territory) {
    const col = id % size - left;
    const row = Math.floor(id / size) - topRow;
    ctx.fillStyle = name === (alliance ? "[" + alliance + "]" : player.textContent) ? "blue" : "gray";
    ctx.fillRect(col * tile + 1, row * tile + 1, marker, marker);
  }
  ctx.restore();
  if (selectedSquare && !profile.open) {
    const col = selectedSquare.col - left;
    const row = selectedSquare.row - topRow;
    if (col < 0 || row < 0 || col * tile >= map.width - 1 || row * tile >= map.height - 1) {
      selectedSquare = null;
      squareInfo.textContent = squareHint;
    }
  }
  const name = territory.get(y * size + x);
  owner.textContent = (name ? "Owned by " + name : "Unclaimed") + (alliance ? " · Alliance squares: " : " · Your squares: ") + totalOwned;
  claim.disabled = claiming || Boolean(name);
  takeTile.hidden = !name || name === (alliance ? "[" + alliance + "]" : player.textContent);
  takeTile.disabled = claiming;
}

async function territoryRpc(endpoint, body) {
  const response = await fetch(rest + "rpc/" + endpoint, {
    method: "POST", keepalive: true, signal: AbortSignal.timeout(8000),
    headers: { apikey, Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!response.ok) throw new Error();
  return response.json();
}

async function refreshTerritory() {
  clearTimeout(territoryTimer);
  const request = ++territoryRequest;
  try {
    const bounds = {
      l: Math.max(0, left), t: Math.max(0, topRow),
      r: Math.min(size - 1, left + cells - 1),
      b: Math.min(size - 1, topRow + cells - 1)
    };
    const view = await territoryRpc("territory_view", bounds);
    if (request !== territoryRequest) return;
    territory = new Map(view.tiles.map(([col, row, name]) => [row * size + col, name]));
    territoryBounds = bounds;
    territoryUnavailable = false;
    showSquareInfo();
    totalOwned = view.mine;
    const totals = new Map(Object.entries(view.individual));
    const shareChanged = profile.open && inspected.some(name => !playerTotals || playerTotals.get(name) !== totals.get(name));
    playerTotals = totals;
    if (shareChanged) renderProfile();
    updateAlliance(view);
    const scores = view.leaders.map(({name, total}) => name + " — " + total);
    if (!scores.length) scores.push("No claims yet");
    ranking.replaceChildren(...scores.map(score => {
      const item = document.createElement("li");
      item.textContent = score;
      return item;
    }));
    if (claimStatus.textContent === "Territory unavailable. Retrying…") claimStatus.textContent = "";
    draw();
  } catch {
    if (request !== territoryRequest) return;
    territoryBounds = null;
    territoryUnavailable = true;
    showSquareInfo();
    claimStatus.textContent = "Territory unavailable. Retrying…";
  }
  if (request === territoryRequest) territoryTimer = setTimeout(refreshTerritory, 2000);
}

claim.addEventListener("click", () => capture(false));
takeTile.addEventListener("click", () => capture(true));

async function capture(taking) {
  if (claiming || !accessToken || logoutButton.disabled) return;
  const token = accessToken;
  const target = { px: x, py: y, expected_life: life };
  if (taking) target.expected_owner = territory.get(y * size + x);
  claiming = claim.disabled = takeTile.disabled = true;
  claimStatus.textContent = taking ? "Taking territory…" : "Claiming…";
  try {
    if (!await savePosition()) throw new Error();
    if (token !== accessToken) return;
    const success = await territoryRpc(taking ? "take_tile" : "claim_tile", target);
    if (token !== accessToken) return;
    claimStatus.textContent = success ? "Claimed X " + (target.px + 1) + ", Y " + (target.py + 1) : "Square taken or position changed.";
  } catch {
    if (token === accessToken) claimStatus.textContent = "Could not confirm claim.";
  } finally {
    if (token === accessToken) {
      claiming = false;
      refreshTerritory();
      drawTerritory();
    }
  }
}
