"use strict";

const achievementsDialog = document.getElementById("achievements");
const achievementList = document.getElementById("achievementList");
const achievements = [
  ["claimed", "Trailblazer", "Territory claimed", 100],
  ["taken", "Conqueror", "Territory taken", 50],
  ["explored", "Pioneer", "Unique squares explored", 1000],
  ["defeated", "Soldier", "Players defeated", 5]
];

let achievementRequest = 0;

document.getElementById("showAchievements").addEventListener("click", async () => {
  if (!accessToken || logoutButton.disabled) return;
  const token = accessToken;
  const request = ++achievementRequest;
  achievementList.textContent = "Loading…";
  achievementsDialog.showModal();
  try {
    if (!await savePosition()) throw new Error();
    if (token !== accessToken || request !== achievementRequest) return;
    const counts = await territoryRpc("my_achievements", {});
    if (token !== accessToken || request !== achievementRequest) return;
    achievementList.replaceChildren(...achievements.map(([key, name, description, goal]) => {
      const row = document.createElement("p");
      const title = document.createElement("strong");
      title.textContent = name;
      const progress = document.createElement("progress");
      progress.max = goal;
      progress.value = counts[key];
      progress.setAttribute("aria-label", name);
      row.append(title, ": " + description + " (" + counts[key] + "/" + goal + ")",
        document.createElement("br"), progress);
      if (counts[key] >= goal) row.append(" ✓ Complete");
      return row;
    }));
  } catch {
    if (token === accessToken && request === achievementRequest) {
      achievementList.textContent = "Could not load achievements. Close and reopen to retry.";
    }
  }
});
