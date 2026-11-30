import { beginDemoRound, beginRound, changeSightingCount, demoSightings, endTrip, finalStandings, finishRound, makeId, newTrip, readTrip, titleCase, topics, validCount } from "./game.mjs";
import { MILE_METERS, MileMeter } from "./gps.mjs";

const byId = id => document.getElementById(id);
const instantiate = id => byId(id).content.firstElementChild.cloneNode(true);
const demoMode = new URLSearchParams(location.search).get("mode") === "demo";
const demoKey = "one-mile-challenge.demo.v1";
const demoSeconds = 8;
const key = demoMode ? demoKey : "one-mile-challenge.trip.v1";
const tripStorage = () => demoMode ? sessionStorage : localStorage;
const initialTrip = () => demoMode ? beginDemoRound() : newTrip([]);
const tabId = makeId();
let storageAvailable = true;
function readStored() {
  try { return tripStorage().getItem(key); }
  catch { storageAvailable = false; return null; }
}
let saved = readStored();
const restoredTrip = readTrip(saved);
let trip = restoredTrip ?? initialTrip();
let screen = demoMode ? "game" : "start";
let setupDraftReady = false;
let peek = false;
let scoreScope = "trip";
let watching = false;
let gpsReady = false;
let watchId = null;
let generation = 0;
let wakeLock = null;
let meter = null;
let chimeContext = null;
let confirmAction = null;
let demoClock = null;
const resumeStatus = () => ({ title: "Mile paused", detail: "Resume to continue from your saved distance.", retry: false });
let gpsStatus = resumeStatus();

function announce(message) { byId("announcement").textContent = message; }

function adopt(raw) {
  saved = raw;
  trip = readTrip(raw) ?? initialTrip();
  setupDraftReady = false;
  if (!demoMode && (screen === "setup" || trip.players.length < 2)) screen = "start";
  if (trip.round?.phase !== "ride" || trip.round.owner !== tabId) {
    stopHardware();
    gpsStatus = resumeStatus();
  }
  peek = false;
  scoreScope = "trip";
  confirmAction = null;
  for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
  render();
}

function commit(next, draw = true) {
  if (storageAvailable) {
    const current = readStored();
    if (storageAvailable && current !== saved) {
      adopt(current);
      announce("The trip was updated in another tab.");
      return false;
    }
    if (storageAvailable) {
      try {
        const raw = JSON.stringify(next);
        tripStorage().setItem(key, raw);
        saved = raw;
      } catch { storageAvailable = false; }
    }
  }
  trip = next;
  byId("storage-note").hidden = storageAvailable;
  if (draw) render();
  return true;
}

window.addEventListener("storage", event => {
  if (!demoMode && (event.key === key || event.key === null) && storageAvailable) {
    const latest = readStored();
    if (latest !== saved) adopt(latest);
  }
});

function patchRound(values, draw = true) {
  return trip.round && commit({ ...trip, round: { ...trip.round, ...values } }, draw);
}
function focusHeading() {
  document.querySelector("main:not([hidden]) h1")?.focus();
}

function stopHardware() {
  generation++;
  watching = false;
  gpsReady = false;
  if (watchId !== null) navigator.geolocation?.clearWatch(watchId);
  watchId = null;
  meter = null;
  if (chimeContext) { void chimeContext.close().catch(() => {}); chimeContext = null; }
  if (wakeLock) { void wakeLock.release().catch(() => {}); wakeLock = null; }
}

function armChime() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!trip.chime || !Audio) return;
  try {
    chimeContext = new Audio();
    void chimeContext.resume().catch(() => {});
  } catch { chimeContext = null; }
}

function ringChime() {
  const ctx = chimeContext;
  if (!ctx || ctx.state !== "running") return;
  try {
    [784, 1175].forEach((frequency, i) => {
      const t = ctx.currentTime + i * .14;
      const note = ctx.createOscillator();
      const volume = ctx.createGain();
      note.frequency.value = frequency;
      volume.gain.setValueAtTime(.001, t);
      volume.gain.exponentialRampToValueAtTime(.07, t + .012);
      volume.gain.exponentialRampToValueAtTime(.001, t + .38);
      note.connect(volume).connect(ctx.destination);
      if (i === 1) note.onended = () => { void ctx.close().catch(() => {}); };
      note.start(t); note.stop(t + .39);
    });
    chimeContext = null;
  } catch { /* stopHardware closes the context if audio was interrupted. */ }
}

async function keepAwake(token) {
  if (!navigator.wakeLock || document.hidden) return;
  try {
    const lock = await navigator.wakeLock.request("screen");
    if (token === generation && watching) wakeLock = lock;
    else await lock.release();
  } catch { /* Screen locking is controlled by the browser and device. */ }
}

function status(title, detail, retry = false) {
  gpsStatus = { title, detail, retry };
}

function pauseGPS(title, detail, retry = false) {
  stopHardware();
  status(title, detail, retry);
  if (trip.round?.phase === "ride" && trip.round.owner === tabId) patchRound({ owner: null });
  else render();
}

function stopDemoClock() {
  window.clearInterval(demoClock);
  demoClock = null;
}

function completeMile() {
  if (trip.round?.phase !== "ride") return;
  stopDemoClock();
  ringChime();
  stopHardware();
  peek = false;
  const round = trip.round;
  const useDemoCount = demoMode && round.usedClicker !== true && round.actual === 0;
  const actual = useDemoCount ? demoSightings(MILE_METERS) : round.actual;
  if (patchRound({ phase: "count", meters: MILE_METERS, owner: null, actual })) {
    focusHeading();
    announce("One mile complete. Review the count before scoring.");
    if (!demoMode) navigator.vibrate?.(180);
  }
}

function runDemoClock() {
  if (!demoMode || document.hidden || demoClock !== null || trip.round?.phase !== "ride") return;
  const round = trip.round;
  const start = performance.now();
  demoClock = window.setInterval(() => {
    if (trip.round?.id !== round.id || trip.round.phase !== "ride") {
      stopDemoClock();
      return;
    }
    const meters = round.meters + (performance.now() - start) / (demoSeconds * 1000) * MILE_METERS;
    if (meters >= MILE_METERS) completeMile();
    else if (patchRound({ meters }, false)) updateRideView();
  }, 160);
}

function startGPS() {
  const round = trip.round;
  if (demoMode || !round || !["guess", "ride"].includes(round.phase)) return;
  stopHardware();
  peek = false;
  if (!patchRound({ phase: "ride", owner: tabId }, false)) return;
  if (!window.isSecureContext) {
    pauseGPS("Open the secure game link", "Use the game’s HTTPS address in your browser to start the mile.", true);
    return;
  }
  if (!navigator.geolocation) {
    pauseGPS("Location unavailable", "Turn on location for your device and open the game in a browser with location access.", true);
    return;
  }

  const token = generation;
  const current = () => watching && token === generation && trip.round?.id === round.id && trip.round.owner === tabId;
  meter = new MileMeter(round.meters);
  watching = true;
  armChime();
  status("Starting the mile", "If prompted, allow location so the game can measure this mile.");
  render();
  focusHeading();

  function positionReceived(position) {
    if (!current()) return;
    const result = meter.accept(position);
    if (result === "ignored") return;
    if (result === "finished") {
      completeMile();
      return;
    }
    if (result === "weak" || result === "reacquiring") {
      status("Distance on hold", "Keep the game open. Your distance will update automatically.", true);
    } else {
      gpsReady = true;
      status("Mile in progress", "Keep the game open while you count.");
    }
    if (meter.meters !== trip.round.meters && !patchRound({ meters: meter.meters }, false)) return;
    if (!peek) updateRideView();
  }

  function positionFailed(error) {
    if (!current()) return;
    if (error.code === 1) {
      pauseGPS("Location access is off", "Allow location for this site in your browser settings, then try again.", true);
      return;
    }
    meter.noteUnavailable();
    status(error.code === 3 ? "Distance update delayed" : "Distance unavailable",
      "Your progress is saved. The game will try again automatically.", true);
    if (!peek) updateRideView();
  }

  try {
    const id = navigator.geolocation.watchPosition(positionReceived, positionFailed,
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    if (current()) {
      watchId = id;
      void keepAwake(token);
    } else navigator.geolocation.clearWatch(id);
  } catch {
    pauseGPS("Couldn’t start the mile", "Open the game in your browser, allow location, and try again.", true);
  }
}

function pauseWhenHidden() {
  if (demoMode) stopDemoClock();
  if (watching) pauseGPS("Mile paused", "Your distance is saved. Keep the game open after you resume.");
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseWhenHidden();
  else runDemoClock();
});
window.addEventListener("pagehide", pauseWhenHidden);
window.addEventListener("pageshow", event => {
  if (event.persisted && storageAvailable) {
    const latest = readStored();
    if (latest !== saved) adopt(latest);
  }
  runDemoClock();
});

function updateDemoSightings() {
  const count = demoSightings(trip.round.meters);
  const topic = topics[trip.round.topic];
  const tally = count + " " + topic[count === 1 ? 0 : 1];
  if (byId("demo-tally").textContent === tally) return;
  byId("demo-tally").textContent = tally;
  byId("demo-objects").textContent = Array(count).fill(topic[2]).join(" ");
}

function canCountSightings() {
  return trip.round?.phase === "ride" && !peek &&
    (demoMode || (watching && gpsReady && trip.round.owner === tabId));
}

function updateCounter() {
  const count = trip.round.actual;
  const output = byId("spot-count");
  if (output.value !== String(count)) output.value = String(count);
  const enabled = canCountSightings();
  byId("spot-add").disabled = !enabled || !validCount(count + 1);
  byId("spot-undo").disabled = !enabled || count === 0;
}

function tapCounter(change) {
  if (!canCountSightings()) return;
  const next = changeSightingCount(trip, change);
  if (next !== trip && commit(next, false)) updateCounter();
}

function updateRideView() {
  updateCounter();
  const distance = trip.round.meters;
  const hundredths = Math.floor(100 * distance / MILE_METERS);
  byId("distance").textContent = (hundredths / 100).toFixed(2);
  const progress = byId("progress");
  progress.setAttribute("aria-valuenow", hundredths);
  progress.firstElementChild.style.width = distance / MILE_METERS * 100 + "%";
  if (demoMode) {
    updateDemoSightings();
    byId("primary").textContent = "Finish demo mile now";
    return;
  }
  if (byId("signal").textContent !== gpsStatus.title) byId("signal").textContent = gpsStatus.title;
  byId("signal-detail").textContent = gpsStatus.detail;
  const direct = byId("open-direct");
  direct.hidden = watching || !gpsStatus.retry || window.top === window || location.protocol !== "https:";
  if (!direct.hidden) direct.href = location.href;
  byId("retry").hidden = !watching || !gpsStatus.retry;
  byId("primary").textContent = watching ? "Pause mile" : gpsStatus.retry ? "Try again" : "Resume mile";
}

function renderScores() {
  const readings = byId("readings");
  readings.replaceChildren();
  const pointsLabel = demoMode ? "demo points" : "trip points";
  const awards = new Map(trip.last?.results.map(r => [r.id, r]) ?? []);
  for (const p of trip.players) {
    const panel = instantiate("readout-template");
    panel.querySelector(".player-name").textContent = p.name;
    const award = awards.get(p.id);
    const value = scoreScope === "mile" ? award?.earned ?? 0 : p.points;
    const digits = panel.querySelector(".digits");
    digits.textContent = String(value).padStart(2, "0");
    digits.classList.toggle("long", value > 99);
    digits.setAttribute("aria-label", value + " " + (scoreScope === "mile" ? "points last mile" : pointsLabel));
    const detail = panel.querySelector(".point-detail");
    if (!award) detail.textContent = scoreScope === "mile" ? "Joined after this mile" : pointsLabel;
    else detail.textContent = scoreScope === "mile" ? "Guessed " + award.guess + " · " + p.points + (demoMode ? " demo pts" : " trip pts")
      : "Guessed " + award.guess + " · +" + award.earned + " last mile";
    readings.append(panel);
  }
  byId("score-switch").hidden = !trip.last;
  for (const button of document.querySelectorAll("[data-scope]")) button.setAttribute("aria-pressed", button.dataset.scope === scoreScope);
}

function renderFinalStandings() {
  const standings = finalStandings(trip.players);
  const winners = standings.filter(player => player.place === 1);
  const tied = winners.length > 1;
  const points = winners[0].points;
  byId("winner-label").textContent = tied ? "Tied for first" : "Winner";
  byId("winner-names").textContent = new Intl.ListFormat("en").format(winners.map(player => player.name));
  byId("winner-total").textContent = points + (points === 1 ? " point" : " points") + (tied ? " each" : "");

  const body = byId("standing-rows");
  body.replaceChildren();
  for (const player of standings) {
    const row = body.insertRow();
    row.classList.toggle("first-place", player.place === 1);
    row.insertCell().textContent = player.place;
    const name = document.createElement("th");
    name.scope = "row";
    name.textContent = player.name;
    row.append(name);
    row.insertCell().textContent = player.points;
  }
}

function stepper(id, labelText, value, fieldName, saveValue) {
  const row = instantiate("stepper-template");
  const label = row.querySelector("label");
  const input = row.querySelector("input");
  const buttons = [...row.querySelectorAll("button")];
  input.id = id;
  input.value = value;
  input.setAttribute("aria-label", fieldName);
  label.htmlFor = id;
  label.textContent = labelText;
  function bounds() {
    buttons[0].disabled = input.validity.valid && input.valueAsNumber === 0;
    buttons[1].disabled = input.validity.valid && input.valueAsNumber === 999;
  }
  function update() {
    if (input.validity.valid && validCount(input.valueAsNumber)) saveValue(input.valueAsNumber);
    bounds();
  }
  for (const button of buttons) {
    const change = Number(button.dataset.step);
    button.setAttribute("aria-label", (change > 0 ? "Increase " : "Decrease ") + fieldName);
    button.addEventListener("click", () => {
      input.value = Math.min(999, Math.max(0, Math.trunc(input.valueAsNumber || 0) + change));
      update();
    });
  }
  input.addEventListener("input", update);
  bounds();
  return row;
}

function guessRows() {
  const rows = byId("guess-rows");
  rows.replaceChildren();
  for (const p of trip.players) {
    rows.append(stepper("guess-" + p.id, p.name, trip.round.guesses[p.id], p.name + "’s guess", n => {
      if (trip.round?.phase === "guess") patchRound({ guesses: { ...trip.round.guesses, [p.id]: n } }, false);
    }));
  }
}
function guessesText() { return trip.players.map(p => p.name + " guessed " + trip.round.guesses[p.id] + ".").join(" "); }

function hasSavedGame() {
  return trip.players.length >= 2 && (trip.ended || !!trip.round || trip.completed > 0);
}

function renderStart() {
  const hasGame = hasSavedGame();
  byId("saved-trip").hidden = !hasGame;
  const resume = byId("continue-trip");
  resume.hidden = !hasGame;
  resume.textContent = trip.ended ? "View final standings" : "Continue trip";
  const start = byId("start-trip");
  start.textContent = hasGame ? "Start a new trip" : "Start a trip →";
  start.classList.toggle("primary", !hasGame);
  start.classList.toggle("secondary", hasGame);
  if (hasGame) {
    byId("saved-trip-label").textContent = trip.ended ? "Your last trip" : "Your trip is saved";
    const detail = trip.ended ? trip.completed + (trip.completed === 1 ? " mile scored" : " miles scored") : "Mile " + (trip.completed + 1);
    byId("saved-trip-summary").textContent = trip.players.map(player => player.name).join(", ") + " · " + detail;
  }
}

function render() {
  const round = trip.round;
  byId("start-view").hidden = screen !== "start";
  byId("setup-view").hidden = screen !== "setup";
  byId("game-view").hidden = screen !== "game";
  byId("setup-back").hidden = screen !== "setup";
  byId("storage-note").hidden = storageAvailable;
  if (screen !== "game") {
    byId("menu").hidden = true;
    if (screen === "start") renderStart();
    return;
  }
  const phase = trip.ended ? "final" : (peek ? "score" : round?.phase ?? "score");
  const number = trip.completed + 1;
  byId("title").textContent = { final: "Final standings", score: demoMode ? "Demo scoreboard" : "Trip scoreboard", guess: "Make your guesses",
    ride: round ? "Spot " + topics[round.topic][1] + "!" : "", count: "Mile complete!" }[phase];
  let mileLabel = "Mile " + number;
  if (phase === "final") mileLabel = "Trip complete · " + trip.completed + (trip.completed === 1 ? " mile scored" : " miles scored");
  else if (phase === "score") mileLabel = trip.completed ? "After mile " + trip.completed : "Ready for mile 1";
  byId("mile-label").textContent = (demoMode ? "Demo · " : "") + mileLabel;
  const sub = byId("subtitle");
  sub.hidden = !(phase === "score" && trip.last);
  if (!sub.hidden) {
    const { actual, topic } = trip.last;
    sub.textContent = actual + " " + topics[topic][actual === 1 ? 0 : 1] + " spotted";
  }
  const menu = byId("menu");
  menu.hidden = demoMode || trip.ended || (peek && !!round);
  menu.textContent = round ? "Trip score" : "Players";
  byId("backglass").hidden = !["score","ride","final"].includes(phase);
  byId("winner-display").hidden = phase !== "final";
  byId("standings").hidden = phase !== "final";
  byId("end-trip").hidden = phase !== "score";
  byId("readings").hidden = phase !== "score";
  byId("odometer").hidden = phase !== "ride";
  byId("spot-counter").hidden = phase !== "ride";
  byId("demo-sightings").hidden = !demoMode || (phase !== "ride" && phase !== "count");
  byId("score-switch").hidden = true;
  for (const section of ["guess","ride","count"]) byId(section + "-panel").hidden = phase !== section;
  byId("rules").hidden = phase !== "guess" && phase !== "score";
  byId("tie-rule").hidden = phase !== "guess";
  byId("minor-actions").hidden = demoMode || !round || peek;
  byId("retry").hidden = true;
  const primary = byId("primary");
  const riding = phase === "ride" && (demoMode || watching);
  primary.classList.toggle("secondary", riding);
  primary.classList.toggle("primary", !riding);
  if (phase === "final") {
    renderFinalStandings();
    primary.textContent = demoMode ? "Start a new demo" : "Start a new trip";
  } else if (phase === "score") {
    renderScores();
    if (peek) primary.textContent = "Back to mile " + number;
    else if (demoMode) primary.textContent = "Play another demo mile";
    else primary.textContent = trip.completed ? "Play next mile" : "Play first mile";
  } else if (phase === "guess") {
    const [, plural, icon] = topics[round.topic];
    byId("target-name").textContent = titleCase(plural);
    byId("target-icon").textContent = icon;
    byId("chime").checked = trip.chime;
    byId("chime").parentElement.hidden = !(window.AudioContext || window.webkitAudioContext);
    guessRows();
    primary.textContent = demoMode ? "Start demo mile" : "Start mile";
  } else if (phase === "ride") {
    byId("spot-topic").textContent = topics[round.topic][0];
    byId("ride-guesses").textContent = guessesText();
    updateRideView();
  } else {
    if (demoMode) updateDemoSightings();
    const label = titleCase(topics[round.topic][1]) + " spotted";
    byId("final-row").replaceChildren(stepper("actual", label, round.actual, "final count", n => {
      if (trip.round?.phase === "count") patchRound({ actual: n }, false);
    }));
    byId("final-guesses").textContent = guessesText();
    primary.textContent = "Score this mile";
  }
}

if (demoMode) {
  byId("exit-demo").hidden = false;
  byId("guess-help").textContent = "The demo mile takes " + demoSeconds + " seconds. Tap once per sighting, or just watch to use the demo count.";
  byId("ride-panel").setAttribute("aria-label", "Demo guesses");
  byId("signal").hidden = true;
  byId("signal-detail").hidden = true;
  byId("storage-note").textContent = "This browser can keep your demo only while this page is open.";
  document.querySelector('[data-scope="trip"]').textContent = "Demo points";
}
byId("spot-add").addEventListener("click", () => tapCounter(1));
byId("spot-undo").addEventListener("click", () => tapCounter(-1));
byId("chime").addEventListener("change", event => {
  if (trip.round?.phase === "guess") commit({ ...trip, chime: event.target.checked }, false);
});
for (const button of document.querySelectorAll("[data-scope]")) button.addEventListener("click", () => {
  scoreScope = button.dataset.scope;
  renderScores();
  announce(button.textContent + " shown.");
});

byId("primary").addEventListener("click", () => {
  if (trip.ended) { requestNewTrip(trip.players); return; }
  if (peek) { peek = false; render(); focusHeading(); return; }
  if (!trip.round) {
    scoreScope = "trip";
    if (commit(demoMode ? beginDemoRound(trip) : beginRound(trip))) focusHeading();
  } else if (trip.round.phase === "guess") {
    if (![...byId("guess-rows").querySelectorAll("input")].every(input => input.reportValidity())) return;
    if (demoMode) {
      if (patchRound({ phase: "ride" })) {
        armChime();
        focusHeading();
        runDemoClock();
      }
    } else startGPS();
  } else if (trip.round.phase === "ride") {
    if (demoMode) completeMile();
    else if (watching) pauseGPS("Mile paused", "Distance starts counting again when you resume.");
    else startGPS();
  } else if (byId("actual").reportValidity()) {
    scoreScope = "trip";
    if (commit(finishRound(trip))) {
      focusHeading();
      announce(trip.players.map(p => p.name + " has " + p.points + (demoMode ? " demo points." : " trip points.")).join(" "));
    }
  }
});
byId("end-trip").addEventListener("click", () => {
  const roundId = trip.round?.id;
  function finish() {
    if (trip.ended || trip.round?.id !== roundId) return;
    if (!commit(endTrip(trip))) return;
    stopDemoClock();
    stopHardware();
    peek = false;
    scoreScope = "trip";
    focusHeading();
    announce([byId("winner-label").textContent, byId("winner-names").textContent, byId("winner-total").textContent].join(". "));
  }
  if (roundId) {
    confirmChange("End this trip?", "Ending the trip discards the unscored mile. You’ll see the standings from scored miles.", "End trip", finish);
  } else finish();
});
byId("retry").addEventListener("click", startGPS);
byId("discard").addEventListener("click", () => {
  if (!trip.round) return;
  const roundId = trip.round.id;
  const discard = () => {
    if (trip.round?.id !== roundId) return;
    stopHardware(); peek = false; scoreScope = "trip";
    if (commit({ ...trip, round: null })) focusHeading();
  };
  if (trip.round.phase === "guess") discard();
  else confirmChange("Cancel this mile?", "This round’s guesses and distance will be discarded. Your trip points are saved.", "Cancel mile", discard);
});

function confirmChange(title, description, actionLabel, callback) {
  confirmAction = callback;
  byId("confirm-title").textContent = title;
  byId("confirm-description").textContent = description;
  byId("confirm").textContent = actionLabel;
  byId("confirm-dialog").showModal();
}
byId("keep").addEventListener("click", () => { confirmAction = null; byId("confirm-dialog").close(); });
byId("confirm-dialog").addEventListener("cancel", () => { confirmAction = null; });
byId("confirm").addEventListener("click", () => {
  const apply = confirmAction;
  confirmAction = null;
  byId("confirm-dialog").close();
  apply?.();
});

const setupRoster = byId("setup-fields");
const editRoster = byId("player-fields");

function numberRoster(roster) {
  [...roster.children].forEach((row, i) => {
    row.querySelector("label").textContent = "Player " + (i + 1);
    const remove = row.querySelector("button");
    remove.hidden = roster.children.length <= 2;
    remove.setAttribute("aria-label", "Remove player " + (i + 1));
  });
  if (roster === setupRoster) updateSetupState();
}
function appendPlayer(roster, id, name) {
  const row = instantiate("player-template");
  row.dataset.player = id;
  const input = row.querySelector("input");
  input.id = roster.id + "-" + id;
  input.value = name;
  input.addEventListener("input", () => {
    input.setCustomValidity("");
    if (roster === setupRoster) updateSetupState();
  });
  row.querySelector("label").htmlFor = input.id;
  row.querySelector("button").addEventListener("click", () => {
    if (roster.children.length <= 2) return;
    const neighbor = row.nextElementSibling ?? row.previousElementSibling;
    row.remove();
    numberRoster(roster);
    neighbor.querySelector("input").focus();
  });
  roster.append(row);
  return input;
}
function fillRoster(roster, players) {
  roster.replaceChildren();
  for (const p of players) appendPlayer(roster, p.id, p.name);
  while (roster.children.length < 2) appendPlayer(roster, makeId(), "");
  numberRoster(roster);
}
function addPlayer(roster, name) {
  const input = appendPlayer(roster, makeId(), name);
  numberRoster(roster);
  input.focus();
  input.select();
}
function draftPlayers(roster) {
  const players = [];
  for (const row of roster.children) {
    const input = row.querySelector("input");
    const name = input.value.trim();
    if (!name) { input.setCustomValidity("Enter a player name."); input.reportValidity(); return null; }
    const id = row.dataset.player;
    players.push({ id, name, points: trip.players.find(p => p.id === id)?.points ?? 0 });
  }
  return players;
}

function updateSetupState() {
  const inputs = [...setupRoster.querySelectorAll("input")];
  const ready = inputs.length >= 2 && inputs.every(input => input.value.trim() && input.validity.valid);
  byId("setup-start").disabled = !ready;
  byId("setup-status").textContent = ready ? inputs.length + " players ready. Let’s hit the road." : "Enter a name for each player.";
}

function openPlayerSetup(players = trip.players, reset = false) {
  if (!setupDraftReady || reset) {
    fillRoster(setupRoster, players);
    setupDraftReady = true;
  }
  screen = "setup";
  render();
  focusHeading();
}

byId("start-trip").addEventListener("click", () => openPlayerSetup());
byId("setup-back").addEventListener("click", () => {
  screen = "start";
  render();
  focusHeading();
});
byId("continue-trip").addEventListener("click", () => {
  if (!hasSavedGame()) return;
  screen = "game";
  peek = false;
  render();
  focusHeading();
});
byId("setup-add").addEventListener("click", () => addPlayer(setupRoster, ""));
byId("setup-form").addEventListener("submit", event => {
  event.preventDefault();
  if (byId("setup-view").hidden) return;
  const players = draftPlayers(setupRoster);
  if (!players || players.length < 2) return;
  const start = () => {
    if (!commit(beginRound(newTrip(players, trip.chime)), false)) return;
    setupDraftReady = false;
    screen = "game";
    scoreScope = "trip";
    peek = false;
    render();
    focusHeading();
  };
  if (hasSavedGame()) confirmChange("Start a new trip?", "Your saved trip will be replaced. Everyone starts at zero points on mile 1.", "Start new trip", start);
  else start();
});
byId("menu").addEventListener("click", () => {
  if (trip.round) { peek = true; scoreScope = "trip"; render(); focusHeading(); return; }
  fillRoster(editRoster, trip.players);
  byId("new-trip").hidden = trip.completed === 0;
  byId("players-dialog").showModal();
});
byId("add-player").addEventListener("click", () => addPlayer(editRoster, "Player " + (editRoster.children.length + 1)));
byId("close-players").addEventListener("click", () => byId("players-dialog").close());
byId("players-form").addEventListener("submit", event => {
  event.preventDefault();
  const players = draftPlayers(editRoster);
  if (!players || trip.round) return;
  const save = () => {
    byId("players-dialog").close();
    commit({ ...trip, players });
  };
  const removed = trip.players.filter(p => p.points > 0 && !players.some(n => n.id === p.id));
  if (removed.length) confirmChange("Remove scored players?", "Saving this list removes the trip points for " + removed.map(p => p.name).join(", ") + ".", "Save list", save);
  else save();
});
function requestNewTrip(players) {
  if (!demoMode) { byId("players-dialog").close(); openPlayerSetup(players, true); return; }
  const game = demoMode ? "demo" : "trip";
  confirmChange("Start a new " + game + "?", "All selected players will start at zero points on mile 1.", "Start new " + game, () => {
    const editor = byId("players-dialog");
    if (editor.open) editor.close();
    scoreScope = "trip"; peek = false;
    const fresh = newTrip(players, trip.chime);
    if (commit(demoMode ? beginDemoRound(fresh) : fresh)) focusHeading();
  });
}
byId("new-trip").addEventListener("click", () => {
  const players = draftPlayers(editRoster);
  if (players && !trip.round) requestNewTrip(players);
});

// A direct demo visit starts on guesses. Keep its draw even if the page reloads before the first tap.
if (demoMode && !restoredTrip) commit(trip, false);
render();
runDemoClock();
