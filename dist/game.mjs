import { MILE_METERS } from "./gps.mjs";

export const topics = [
  ["red car", "red cars", "🚗"], ["yellow sign", "yellow signs", "⚠️"], ["pickup truck", "pickup trucks", "🛻"],
  ["blue car", "blue cars", "🚙"], ["mailbox", "mailboxes", "📫"], ["bus", "buses", "🚌"],
  ["flag", "flags", "🚩"], ["cow", "cows", "🐄"], ["bridge", "bridges", "🌉"]
];
export const titleCase = text => text[0].toUpperCase() + text.slice(1);
export const validCount = n => Number.isSafeInteger(n) && n >= 0 && n <= 999;
const validPoints = n => Number.isSafeInteger(n) && n >= 0;
const validTopic = n => Number.isInteger(n) && n >= 0 && n < topics.length;
export const makeId = () => globalThis.crypto?.randomUUID?.() ??
  Date.now().toString(36) + Math.random().toString(36).slice(2);

export function newTrip(players, chime = true) {
  return {
    version: 1, completed: 0, round: null, last: null, chime,
    players: players ? players.map(p => ({ id: p.id, name: p.name, points: 0 })) :
      [1, 2].map(n => ({ id: makeId(), name: "Player " + n, points: 0 }))
  };
}

export function beginRound(trip) {
  if (trip.round) return trip;
  const topic = trip.last ? (trip.last.topic + 1) % topics.length : 0;
  return { ...trip, round: { id: makeId(), phase: "guess", topic, meters: 0, owner: null, actual: 0,
    guesses: Object.fromEntries(trip.players.map(p => [p.id, 0])) } };
}

export function beginDemoRound(trip = newTrip([{ id: "maya", name: "Maya" }, { id: "leo", name: "Leo" }])) {
  if (trip.round) return trip;
  const next = beginRound(trip);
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

export function readTrip(raw) {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (s?.version !== 1 || !validPoints(s.completed) || !Array.isArray(s.players) || s.players.length < 2) return null;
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
    return s;
  } catch { return null; }
}
