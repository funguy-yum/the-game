"use strict";

const extras = document.getElementById("extras");
const favorites = document.getElementById("favorites");
const puzzle = document.getElementById("puzzle");
const feedback = document.getElementById("feedback");
let ownFacts = {};
let challenge;

function openExtra(form, title) {
  favorites.hidden = form !== favorites;
  puzzle.hidden = form !== puzzle;
  document.getElementById("extraTitle").textContent = title;
  feedback.textContent = "";
  extras.showModal();
}

function editFavorites() {
  for (const input of favorites.querySelectorAll("input")) {
    input.value = ownFacts[input.name] ?? "";
  }
  openExtra(favorites, "Edit favorites");
}

favorites.addEventListener("submit", async event => {
  event.preventDefault();
  const token = accessToken;
  const facts = {};
  for (const [key, value] of new FormData(favorites)) facts[key] = value.trim();
  const save = favorites.querySelector("button");
  save.disabled = true;
  try {
    const response = await fetch(authUrl + "/user", {
      method: "PUT",
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ data: { game_facts: facts } }),
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error();
    const user = await response.json();
    if (token !== accessToken) return;
    ownFacts = user.user_metadata.game_facts;
    if (profile.open) renderProfile();
    if (!favorites.hidden) extras.close();
  } catch {
    if (token === accessToken && !favorites.hidden) feedback.textContent = "Could not save favorites. Try again.";
  } finally {
    save.disabled = false;
  }
});

function dailySquare(now) {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles" }).format(now);
  const day = Date.parse(date) / 86400000;
  const col = 1 + (day * 37 + 17) % 99;
  const row = 1 + (day * 53 + 41) % 100;
  const difference = col === row ? "X and Y are equal." :
    (col > row ? "X exceeds Y by " : "Y exceeds X by ") + Math.abs(col - row) + ".";
  return { date, col, row, clue: "Find the hidden square. X + Y = " + (col + row) + ". " + difference };
}

document.getElementById("daily").addEventListener("click", () => {
  challenge = dailySquare(new Date());
  puzzle.reset();
  document.getElementById("clues").textContent = challenge.clue;
  openExtra(puzzle, "Daily puzzle · " + challenge.date);
});

puzzle.addEventListener("submit", event => {
  event.preventDefault();
  const col = puzzle.elements.col.valueAsNumber;
  const row = puzzle.elements.row.valueAsNumber;
  feedback.textContent = col === challenge.col && row === challenge.row
    ? "Solved! You found the hidden square."
    : "Try again. Check both the sum and the difference.";
});
