"use strict";

const profile = document.getElementById("profile");
const details = document.getElementById("details");
let inspected = [];
let ownHealth = null;
let ownGrade;
const gradeNames = new Map(["Freshman", "Sophomore", "Junior", "Senior"].map(name => [name.toLowerCase(), name]));

let attackRange = null;
player.addEventListener("click", () => {
  inspected = [player.textContent];
  renderProfile();
  profile.showModal();
});
const health = document.getElementById("health");
const attackStatus = document.getElementById("attackStatus");
let attacking = false;
let attackVersion = 0;
profile.addEventListener("close", () => { attackStatus.textContent = ""; });

async function attack(name) {
  if (attacking || !accessToken || members.includes(name)) return;
  const token = accessToken;
  attacking = true;
  attackStatus.textContent = "";
  renderProfile();
  try {
    if (!await savePosition() || token !== accessToken) throw new Error();
    const response = await fetch(rest + "rpc/attack_player", {
      method: "POST",
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ target_name: name }),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error();
    const remaining = await response.json();
    if (token !== accessToken) return;
    if (remaining === -2) {
      if (profile.open && inspected.includes(name)) attackStatus.textContent = "You cannot attack a teammate.";
      refreshTerritory();
      return;
    }
    if (remaining === -1) {
      if (profile.open && inspected.includes(name)) attackStatus.textContent = "Target is no longer in range.";
      return;
    }
    attackVersion++;
    const target = others.find(person => person.name === name);
    if (target) target.health = remaining;
    if (remaining === 3 && inspected.includes(name)) profile.close();
  } catch {
    if (token === accessToken && profile.open && inspected.includes(name)) {
      attackStatus.textContent = "Attack could not be confirmed. Check health before trying again.";
    }
  } finally {
    if (token === accessToken) {
      attacking = false;
      if (profile.open) renderProfile();
    }
  }
}

const mapPercent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 4 });

function mapShare(person) {
  if (!playerTotals) return "Loading…";
  const squares = playerTotals.get(person.name) ?? 0;
  return mapPercent.format(squares / (size * size));
}

const profileFields = [
  ["Username", person => person.name],
  ["Map captured", mapShare],
  ["Grade", person => gradeNames.get(person.grade) ?? "Not provided"],
  ["Health", person => person.health == null ? "Loading…" : person.health + "/3"]
];

function renderProfile() {
  const selected = others.filter(person => inspected.includes(person.name));
  const self = { name: player.textContent, health: ownHealth, grade: ownGrade, facts: ownFacts };
  if (inspected.includes(self.name)) selected.unshift(self);
  if (!selected.length) return profile.close();
  details.replaceChildren(...selected.map(person => {
    const section = document.createElement("section");
    for (const [label, value] of profileFields) {
      const line = document.createElement("p");
      line.textContent = label + ": " + value(person);
      section.append(line);
    }
    for (const key of ["artist", "dessert", "color"]) {
      if (!person.facts?.[key]) continue;
      const line = document.createElement("p");
      line.textContent = "Favorite " + key + ": " + person.facts[key];
      section.append(line);
    }
    if (person === self) {
      const edit = document.createElement("button");
      edit.textContent = "Edit favorites";
      edit.addEventListener("click", editFavorites);
      section.append(edit);
      const range = document.createElement("p");
      range.textContent = "Attack range: " + (attackRange ?? "Loading…");
      section.append(range);
      return section;
    }
    if (members.includes(person.name)) {
      section.append("Alliance teammate");
      return section;
    }
    const distance = Math.max(Math.abs(x - person.x), Math.abs(y - person.y));
    const inRange = distance >= 1 && distance <= attackRange;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = inRange ? "Attack" : distance === 0 ? "Move to a neighboring tile" : "Out of range";
    button.disabled = !inRange || attacking || person.health <= 0;
    button.addEventListener("click", () => attack(person.name));
    section.append(button);
    return section;
  }));
}
const syncStatus = document.getElementById("sync");

async function refreshPlayers() {
  const token = accessToken;
  const version = attackVersion;
  try {
    const response = await fetch(rest + "rpc/player_snapshot", {
      method: "POST", headers: { apikey, Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw new Error();
    const snapshot = await response.json();
    const players = snapshot.players;
    if (token !== accessToken) return;
    const spawn = snapshot.position;
    if (attackRange !== snapshot.attack_range) {
      attackRange = snapshot.attack_range;
      if (profile.open) renderProfile();
    }
    if (spawn && spawn.life > life) {
      clearTimeout(timer);
      timer = null;
      life = spawn.life;
      pendingSteps.length = 0;
      saved = revision = spawn.revision;
      x = spawn.x;
      y = spawn.y;
      profile.close();
      queueDeath(spawn);
      displayReport();
      saveStatus.textContent = "";
      draw();
    }
    if (ownHealth !== snapshot.health) {
      ownHealth = snapshot.health;
      health.textContent = "Health: " + ownHealth + "/3";
      if (profile.open && inspected.includes(player.textContent)) renderProfile();
    }
    syncStatus.textContent = "";
    if (version === attackVersion && JSON.stringify(players) !== JSON.stringify(others)) {
      others = players;
      renderTeammates();
      if (profile.open) renderProfile();
      draw();
    }
  } catch {
    if (token === accessToken) syncStatus.textContent = "Player positions may be outdated. Retrying…";
  }
  if (token === accessToken) poll = setTimeout(refreshPlayers, 1000);
}
