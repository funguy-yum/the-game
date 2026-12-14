"use strict";

const grade = document.getElementById("grade");
const gradeField = document.getElementById("gradeField");
const submitEntry = document.getElementById("submitEntry");
const switchEntry = document.getElementById("switchEntry");

function setSignupMode(signup) {
  gradeField.hidden = !signup;
  grade.value = "";
  password.autocomplete = signup ? "new-password" : "current-password";
  submitEntry.value = signup ? "signup" : "login";
  submitEntry.textContent = signup ? "Create account" : "Log in";
  switchEntry.textContent = signup ? "Back to login" : "Create account";
  message.textContent = "";
}

switchEntry.addEventListener("click", () => setSignupMode(gradeField.hidden));

entry.addEventListener("submit", async event => {
  event.preventDefault();
  if (entry.ariaBusy === "true") return;
  const signup = submitEntry.value === "signup";
  const name = username.value.toLowerCase();
  const credentials = { email: name + "@players.example.invalid", password: password.value };
  if (signup && grade.value) credentials.data = { grade_level: grade.value };
  entry.ariaBusy = "true";
  for (const field of entry.elements) field.disabled = true;
  message.textContent = "Connecting…";
  try {
    if (signup) {
      const settings = await fetch(authUrl + "/settings", { headers: { apikey }, cache: "no-store" });
      if (!settings.ok) throw new Error();
      if (!(await settings.json()).mailer_autoconfirm) {
        message.textContent = "Username registration is unavailable while email confirmation is required.";
        return;
      }
    }
    const response = await fetch(authUrl + (signup ? "/signup" : "/token?grant_type=password"), {
      method: "POST",
      headers: { apikey, "Content-Type": "application/json" },
      body: JSON.stringify(credentials)
    });
    const data = await response.json();
    if (!response.ok || !data.access_token) {
      if (response.status === 429) message.textContent = "Too many attempts. Try again later.";
      else if (!signup) message.textContent = "Login failed. Check your username and password.";
      else message.textContent = "Could not create account. Check your password or try a different username.";
      return;
    }
    setSignupMode(false);
    const result = await fetch(rest + "player_positions?select=x,y,revision,life,seen_life,last_death&user_id=eq." + encodeURIComponent(data.user.id), {
      headers: { apikey, Authorization: "Bearer " + data.access_token }, cache: "no-store"
    });
    if (!result.ok) {
      message.textContent = "Could not load your position. Log in again.";
      return;
    }
    const [last] = await result.json();
    x = last?.x ?? Math.floor(size / 2);
    y = last?.y ?? Math.floor(size / 2);
    saved = revision = last?.revision ?? 0;
    life = last?.life ?? 0;
    saveStatus.textContent = "";
    accessToken = data.access_token;
    ownGrade = data.user.user_metadata?.grade_level;
    ownFacts = data.user.user_metadata?.game_facts ?? {};
    expiry = setTimeout(() => leaveGame("Session expired. Log in again."), data.expires_in * 1000);
    message.textContent = "";
    player.textContent = name;
    entry.reset();
    entry.hidden = true;
    game.hidden = false;
    resize();
    refreshTerritory();
    refreshPlayers();
    if (!signup) showLoginReport(last);
  } catch {
    message.textContent = "Could not connect to Supabase. Try again.";
  } finally {
    password.value = "";
    entry.ariaBusy = "false";
    for (const field of entry.elements) field.disabled = false;
  }
});

function leaveGame(reason) {
  achievementsDialog.close();
  achievementList.replaceChildren();
  pendingSteps.length = 0;
  document.getElementById("deathReport").textContent = "";
  document.getElementById("lossSummary").textContent = "";
  document.getElementById("lossList").replaceChildren();
  position.textContent = "";
  ctx.clearRect(0, 0, map.width, map.height);
  pendingDeath = null;
  pendingLosses = [];
  loginReport.close();
  flushActivity();
  lastSent = 0;
  activityStatus.textContent = "";
  extras.close();
  favorites.reset();
  ownFacts = {};
  resetTerritory();
  attacking = false;
  health.textContent = "";
  ownHealth = null;
  ownGrade = null;
  attackRange = null;
  profile.close();
  inspected = [];
  details.replaceChildren();
  clearTimeout(poll);
  others = [];
  syncStatus.textContent = "";
  clearTimeout(expiry);
  clearTimeout(timer);
  timer = null;
  logoutButton.disabled = false;
  accessToken = null;
  message.textContent = reason;
  entry.reset();
  game.hidden = true;
  player.textContent = "";
  entry.hidden = false;
  username.focus();
}

logoutButton.addEventListener("click", async () => {
  const token = accessToken;
  logoutButton.disabled = true;
  const ok = await savePosition();
  if (token !== accessToken) return;
  leaveGame(ok ? "" : "Signed out without saving your latest movement.");
  try {
    const response = await fetch(authUrl + "/logout?scope=local", {
      method: "POST", headers: { apikey, Authorization: "Bearer " + token }
    });
    if (!response.ok) throw new Error();
  } catch {
    if (!accessToken) message.textContent = "Signed out locally. Server logout could not be confirmed.";
  }
});
