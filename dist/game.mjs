import { MILE_METERS } from "./gps.mjs";

// Saved rounds use these array indices. Append new targets to keep older trips readable.
export const topics = [
  ["red car", "red cars", "🚗"],
  ["yellow sign", "yellow signs", "⚠️"],
  ["pickup truck", "pickup trucks", "🛻"],
  ["blue car", "blue cars", "🚙"],
  ["mailbox", "mailboxes", "📫"],
  ["bus", "buses", "🚌"],
  ["flag", "flags", "🚩"],
  ["cow", "cows", "🐄"],
  ["bridge", "bridges", "🌉"],
  ["taxi", "taxis", "🚕"],
  ["police car", "police cars", "🚓"],
  ["motorcycle", "motorcycles", "🏍️"],
  ["bicycle", "bicycles", "🚲"],
  ["school bus", "school buses", "🚌"],
  ["delivery van", "delivery vans", "🚐"],
  ["semi truck", "semi trucks", "🚛"],
  ["dump truck", "dump trucks", "🚚"],
  ["tow truck", "tow trucks", "🛻"],
  ["garbage truck", "garbage trucks", "🚛"],
  ["fire engine", "fire engines", "🚒"],
  ["ambulance", "ambulances", "🚑"],
  ["tractor", "tractors", "🚜"],
  ["RV", "RVs", "🚐"],
  ["car with a roof box", "cars with roof boxes", "🚙"],
  ["train car", "train cars", "🚃"],
  ["boat on a trailer", "boats on trailers", "🚤"],
  ["stop sign", "stop signs", "🛑"],
  ["traffic light", "traffic lights", "🚦"],
  ["speed limit sign", "speed limit signs", "🔢"],
  ["crosswalk", "crosswalks", "🚶"],
  ["railroad crossing", "railroad crossings", "🚂"],
  ["bus stop", "bus stops", "🚏"],
  ["streetlight", "streetlights", "💡"],
  ["fire hydrant", "fire hydrants", "💧"],
  ["traffic cone", "traffic cones", "🚧"],
  ["utility pole", "utility poles", "⚡"],
  ["billboard", "billboards", "🪧"],
  ["street name sign", "street name signs", "🪧"],
  ["yield sign", "yield signs", "🔻"],
  ["one-way sign", "one-way signs", "➡️"],
  ["gas station", "gas stations", "⛽"],
  ["grocery store", "grocery stores", "🛒"],
  ["school", "schools", "🏫"],
  ["fire station", "fire stations", "🚒"],
  ["barn", "barns", "🏡"],
  ["silo", "silos", "🌾"],
  ["water tower", "water towers", "💧"],
  ["wind turbine", "wind turbines", "🌬️"],
  ["playground", "playgrounds", "🛝"],
  ["basketball hoop", "basketball hoops", "🏀"],
  ["picnic table", "picnic tables", "🧺"],
  ["roof with solar panels", "roofs with solar panels", "☀️"],
  ["brick house", "brick houses", "🧱"],
  ["horse", "horses", "🐎"],
  ["dog", "dogs", "🐕"],
  ["bird on a wire", "birds on wires", "🐦"],
  ["duck", "ducks", "🦆"],
  ["pond", "ponds", "🌊"],
  ["hay bale", "hay bales", "🌾"],
  ["pine tree", "pine trees", "🌲"]
];
const topicIds = topics.map((_, index) => index);
export const titleCase = text => text[0].toUpperCase() + text.slice(1);
export const validCount = n => Number.isSafeInteger(n) && n >= 0 && n <= 999;
const validPoints = n => Number.isSafeInteger(n) && n >= 0;
const validTopic = n => Number.isInteger(n) && n >= 0 && n < topics.length;
export const makeId = () => globalThis.crypto?.randomUUID?.() ??
  Date.now().toString(36) + Math.random().toString(36).slice(2);

export function newTrip(players, chime = true) {
  return {
    version: 1, completed: 0, ended: false, round: null, last: null, drawnTopics: [], chime,
    players: (players ?? []).map(p => ({ id: p.id, name: p.name, points: 0 }))
  };
}

export function isTripInProgress(trip) {
  return !trip.ended && (Boolean(trip.round) || trip.completed > 0);
}

export function updatePlayers(trip, roster) {
  const round = trip.round;
  if (roster.length < 2 || trip.ended || (round && round.phase !== "guess")) return trip;
  const points = new Map(trip.players.map(p => [p.id, p.points]));
  const players = roster.map(({ id, name }) => ({ id, name, points: points.get(id) ?? 0 }));
  if (!round) return { ...trip, players };
  const guesses = Object.fromEntries(players.map(p => [p.id, round.guesses[p.id] ?? 0]));
  return { ...trip, players, round: { ...round, guesses } };
}

export function beginRound(trip) {
  if (trip.ended || trip.round || trip.players.length < 2) return trip;
  const history = trip.drawnTopics ?? (trip.last ? [trip.last.topic] : []);
  const newCycle = history.length === topics.length;
  // At the cycle boundary the last draw becomes eligible again after one mile.
  const excluded = newCycle ? history.slice(-1) : history;
  const choices = topicIds.filter(id => !excluded.includes(id));
  const topic = choices[Math.floor(Math.random() * choices.length)];
  const drawnTopics = newCycle ? [topic] : [...history, topic];
  return { ...trip, drawnTopics, round: { id: makeId(), phase: "guess", topic, meters: 0, owner: null, actual: 0,
    guesses: Object.fromEntries(trip.players.map(p => [p.id, 0])) } };
}

export function beginDemoRound(trip = newTrip([{ id: "maya", name: "Maya" }, { id: "leo", name: "Leo" }])) {
  const next = beginRound(trip);
  if (next === trip) return trip;
  const guesses = Object.fromEntries(trip.players.map((p, i) => [p.id, i % 2 === 0 ? 4 : 2]));
  return { ...next, round: { ...next.round, guesses } };
}

const demoStops = [.15, .38, .62, .85];
export function demoSightings(meters) {
  return demoStops.filter(miles => meters >= miles * MILE_METERS).length;
}

export function changeSightingCount(trip, change) {
  const round = trip.round;
  if (round?.phase !== "ride" || (change !== 1 && change !== -1)) return trip;
  const actual = round.actual + change;
  if (!validCount(actual)) return trip;
  return { ...trip, round: { ...round, actual, usedClicker: true } };
}

export function finishRound(trip) {
  const r = trip.round;
  if (r?.phase !== "count" || r.meters !== MILE_METERS || !validCount(r.actual)) return trip;
  const errors = trip.players.map(p => Math.abs(r.guesses[p.id] - r.actual));
  const best = Math.min(...errors);
  const results = trip.players.map((p, i) => ({
    id: p.id, guess: r.guesses[p.id], earned: errors[i] === best ? (best === 0 ? 2 : 1) : 0
  }));
  return { ...trip, completed: trip.completed + 1, round: null,
    last: { topic: r.topic, actual: r.actual, results },
    players: trip.players.map((p, i) => ({ ...p, points: p.points + results[i].earned })) };
}

export function endTrip(trip) {
  if (trip.ended || trip.players.length < 2) return trip;
  return { ...trip, ended: true, round: null };
}

export function finalStandings(players) {
  const sorted = [...players].sort((a, b) => b.points - a.points);
  let place = 0;
  return sorted.map((player, index) => {
    if (index === 0 || player.points !== sorted[index - 1].points) place = index + 1;
    return { ...player, place };
  });
}

export function readTrip(raw) {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (s?.version !== 1 || !validPoints(s.completed) || !Array.isArray(s.players) || s.players.length < 2) return null;
    if (s.ended === undefined) s.ended = false;
    if (typeof s.ended !== "boolean" || (s.ended && s.round !== null)) return null;
    const ids = new Set();
    for (const p of s.players) {
      if (!p || typeof p.id !== "string" || !p.id || ids.has(p.id) || typeof p.name !== "string" ||
          !p.name.trim() || !validPoints(p.points)) return null;
      ids.add(p.id);
    }
    if (s.last !== null) {
      if (!validTopic(s.last.topic) || !validCount(s.last.actual) || !Array.isArray(s.last.results) ||
          !s.last.results.every(r => r && typeof r.id === "string" && validCount(r.guess) && [0,1,2].includes(r.earned))) return null;
    }
    const r = s.round;
    if (r !== null && (!r || typeof r.id !== "string" || !["guess","ride","count"].includes(r.phase) ||
        !validTopic(r.topic) || !Number.isFinite(r.meters) || r.meters < 0 || r.meters > MILE_METERS ||
        (r.phase === "count") !== (r.meters === MILE_METERS) || !validCount(r.actual) ||
        !(r.owner === null || typeof r.owner === "string") || !s.players.every(p => validCount(r.guesses?.[p.id])))) return null;
    if (typeof s.chime !== "boolean") s.chime = true;
    const history = Array.isArray(s.drawnTopics) ? s.drawnTopics : [s.last?.topic, r?.topic];
    s.drawnTopics = [...new Set(history.filter(validTopic))];
    return s;
  } catch { return null; }
}
