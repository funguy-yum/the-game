"use strict";

const teamDialog = document.getElementById("teamDialog");
const teamOpen = document.getElementById("teamOpen");
const teamEntry = document.getElementById("teamEntry");
const teamInvite = document.getElementById("teamInvite");
const teamStatus = document.getElementById("teamStatus");
const invites = document.getElementById("invites");
let alliance = null, members = [], busyTeam = false;

function renderTeammates() {
  if (!teamDialog.open) return;
  document.getElementById("teammates").replaceChildren(...members.map(name => {
    const pos = name === player.textContent ? {x,y} : others.find(p => p.name === name);
    const row = document.createElement("li");
    row.textContent = name + (pos ? " — X " + (pos.x + 1) + ", Y " + (pos.y + 1) : " — locating…");
    return row;
  }));
}

function updateAlliance(view) {
  const changed = alliance !== view.team || members.join() !== view.members.join();
  alliance = view.team;
  members = view.members;
  if (changed && profile.open) renderProfile();
  const title = alliance ? alliance + " (" + members.length + "/4)" : "Alliance";
  teamOpen.textContent = title + (view.invites.length ? " · Invites: " + view.invites.length : "");
  document.getElementById("teamHeading").textContent = title;
  teamEntry.hidden = !!alliance;
  document.getElementById("teamPanel").hidden = !alliance;
  teamInvite.hidden = members.length >= 4;
  renderTeammates();
  const key = JSON.stringify([alliance, view.invites]);
  if (invites.dataset.key === key) return;
  invites.dataset.key = key;
  invites.replaceChildren(...view.invites.map(name => {
    const row = document.createElement("p");
    row.textContent = "Invitation to " + name + " ";
    if (!alliance) {
      const join = document.createElement("button");
      join.textContent = "Enter passcode";
      join.onclick = () => {
        teamEntry.elements.label.value = name;
        teamEntry.elements.code.value = "";
        teamEntry.elements.code.focus();
      };
      row.append(join);
    }
    const dismiss = document.createElement("button");
    dismiss.textContent = "Dismiss";
    dismiss.onclick = () => teamAction("dismiss", name);
    row.append(dismiss);
    return row;
  }));
}

function resetAlliance() {
  teamDialog.close();
  teamEntry.reset();
  teamInvite.reset();
  busyTeam = false;
  teamStatus.textContent = "";
  document.getElementById("teammates").replaceChildren();
  updateAlliance({team:null, members:[], invites:[]});
}

async function teamAction(op, label = "", code = "") {
  if (busyTeam || !accessToken) return;
  busyTeam = true;
  const token = accessToken;
  teamStatus.textContent = "Updating…";
  try {
    const response = await fetch(rest + "rpc/team_action", {
      method: "POST", signal: AbortSignal.timeout(10000),
      headers: { apikey, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({op, label, code})
    });
    const result = await response.json();
    if (token !== accessToken) return;
    if (response.status === 429) {
      teamStatus.textContent = "Too many attempts. Wait 10 seconds and try again.";
      return;
    }
    if (!response.ok) {
      teamStatus.textContent = result.code === "P0001" ? result.message : "Could not update alliance.";
      return;
    }
    teamEntry.reset();
    teamInvite.reset();
    teamStatus.textContent = {create:"Alliance created.", join:"Joined alliance.", leave:"Left alliance.",
      invite:"Invitation sent. Share your alliance passcode separately.", dismiss:"Invitation dismissed."}[op];
    await refreshTerritory();
  } catch {
    if (token === accessToken) teamStatus.textContent = "Could not confirm the change. Check your alliance.";
  } finally {
    if (token === accessToken) busyTeam = false;
  }
}

teamOpen.onclick = () => {
  teamStatus.textContent = "";
  teamDialog.showModal();
  renderTeammates();
};
teamDialog.onclose = () => { teamEntry.elements.code.value = ""; };
teamEntry.onsubmit = event => {
  event.preventDefault();
  teamAction(event.submitter?.value ?? "join", teamEntry.elements.label.value, teamEntry.elements.code.value);
};
teamInvite.onsubmit = event => {
  event.preventDefault();
  teamAction("invite", teamInvite.elements.handle.value);
};
document.getElementById("teamLeave").onclick = () => teamAction("leave");
