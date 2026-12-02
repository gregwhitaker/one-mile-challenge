import test from "node:test";
import assert from "node:assert/strict";
import { MileMeter, MILE_METERS, segmentMeters } from "../dist/gps.mjs";
import { beginDemoRound, beginRound, changeSightingCount, demoSightings, endTrip, finalStandings, finishRound, isTripInProgress, newTrip, readTrip, topics, updatePlayers } from "../dist/game.mjs";

const base = 1_800_000_000_000;
const degreesPerMeter = 180 / (Math.PI * 6371008.8);
function fix(x, y, seconds, accuracy = 3) {
  return { timestamp: base + seconds * 1000, coords: {
    latitude: y * degreesPerMeter, longitude: x * degreesPerMeter, accuracy
  } };
}
function feed(meter, x, y, seconds, accuracy = 3) {
  const p = fix(x, y, seconds, accuracy);
  return meter.accept(p, p.timestamp);
}

test("an out-and-back drive finishes at one accumulated mile", () => {
  const m = new MileMeter(0, base);
  feed(m, 0, 0, 0);
  for (let i = 1; i <= 20; i++) feed(m, i * 40, 0, i * 2);
  for (let i = 1; i <= 20; i++) feed(m, 800 - i * 40, 0, (20 + i) * 2);
  assert.ok(Math.abs(m.meters - 1600) < 0.001);
  assert.equal(feed(m, 10, 0, 82), "finished");
  assert.equal(m.meters, MILE_METERS);
  assert.equal(feed(m, 50, 0, 84), "finished");
  assert.equal(m.meters, 1609.344);
});

test("stationary noise and elapsed time earn no distance; slow clear motion eventually counts", () => {
  const m = new MileMeter(0, base);
  feed(m, 0, 0, 0, 8);
  for (let i = 1; i < 250; i++) feed(m, 5 * Math.sin(i), 5 * Math.cos(i), i, 8);
  assert.equal(m.meters, 0);
  for (let i = 1; i <= 20; i++) feed(m, i * 2, 0, 249 + i, 8);
  assert.ok(m.meters >= 32 && m.meters <= 40.001);
});

test("gaps, low accuracy, and jumps require a fresh anchor", () => {
  const m = new MileMeter(0, base);
  feed(m, 0, 0, 0);
  feed(m, 40, 0, 2);
  const recorded = m.meters;
  assert.equal(feed(m, 5000, 0, 3), "reacquiring");
  assert.equal(feed(m, 42, 0, 4), "locked");
  assert.equal(feed(m, 600, 0, 10, 200), "weak");
  assert.equal(feed(m, 950, 0, 25), "locked");
  assert.equal(feed(m, 2500, 100, 90), "locked");
  assert.equal(m.meters, recorded);
  m.breakContinuity();
  feed(m, 5000, 0, 92);
  assert.equal(m.meters, recorded);
  feed(m, 5040, 0, 94);
  assert.ok(Math.abs(m.meters - 80) < .001);
});

test("malformed, old, duplicate and future readings cannot advance the mile", () => {
  const m = new MileMeter(0, base);
  feed(m, 0, 0, 1);
  for (const [p, now] of [[fix(10, 0, 1), base + 1000], [fix(10, 0, .5), base + 1000],
    [fix(10, 0, 2), base + 25000], [fix(100, 0, 1000), base + 3000]]) {
    assert.equal(m.accept(p, now), "ignored");
  }
  assert.equal(m.accept({ timestamp: base + 3000, coords: { latitude: 91, longitude: 2, accuracy: 3 } }, base + 3000), "weak");
  assert.equal(feed(m, 5, 0, 4, NaN), "weak");
  assert.equal(m.meters, 0);
});

test("a momentary unavailable event preserves good motion; an outage rebases", () => {
  const m = new MileMeter(0, base);
  feed(m, 0, 0, 0);
  m.noteUnavailable();
  feed(m, 35, 0, 1);
  assert.ok(Math.abs(m.meters - 35) < .001);
  m.noteUnavailable();
  feed(m, 450, 0, 12);
  assert.ok(Math.abs(m.meters - 35) < .001);
});

test("resume keeps the measured distance without joining the two locations", () => {
  const m = new MileMeter(900, base);
  feed(m, 1000000, 10000, 0);
  assert.equal(m.meters, 900);
  feed(m, 1000030, 10000, 2);
  assert.ok(Math.abs(m.meters - 930) < .001);
  const crossing = segmentMeters({lat: 0, lon: 179.9999}, {lat: 0, lon: -179.9999});
  assert.ok(crossing > 22 && crossing < 23);
});

const pair = [{ id: "sam", name: "Sam" }, { id: "riley", name: "Riley" }];

test("a new real game is empty and needs two players to start", () => {
  const empty = newTrip();
  assert.deepEqual(empty.players, []);
  assert.equal(beginRound(empty), empty);
  const onePlayer = newTrip(pair.slice(0, 1));
  assert.equal(beginRound(onePlayer), onePlayer);
  const started = beginRound(newTrip(pair));
  assert.deepEqual(started.players.map(p => p.name), ["Sam", "Riley"]);
  assert.equal(started.round.phase, "guess");
});

function ready(trip, guesses, actual) {
  const t = beginRound(trip);
  t.round.guesses = Object.fromEntries(t.players.map((p, i) => [p.id, guesses[i]]));
  Object.assign(t.round, { phase: "count", actual, meters: MILE_METERS });
  return t;
}

test("only an unfinished trip with an open or scored mile needs a replacement prompt", () => {
  const roster = newTrip(pair);
  const guessing = beginRound(roster);
  const canceled = { ...guessing, round: null };
  const scored = finishRound(ready(newTrip(pair), [2, 4], 2));
  assert.equal(isTripInProgress(newTrip()), false);
  assert.equal(isTripInProgress(readTrip(JSON.stringify(roster))), false);
  assert.equal(isTripInProgress(readTrip(JSON.stringify(canceled))), false);
  assert.equal(isTripInProgress(guessing), true);
  assert.equal(isTripInProgress(scored), true);
  assert.equal(isTripInProgress(endTrip(guessing)), false);
  assert.equal(isTripInProgress(readTrip(JSON.stringify(endTrip(scored)))), false);
});

test("editing players on the guess screen keeps their guesses and earned points by ID", () => {
  const original = ["Sam", "Rowan", "Maya"].map(name => ({ id: name, name }));
  const scored = finishRound(ready(newTrip(original), [2, 3, 2], 2));
  const next = beginRound(scored);
  next.round.guesses = { Sam: 5, Rowan: 7, Maya: 3 };
  const roster = [original[2], { id: "new", name: "Riley" }, { id: "Sam", name: "Sammy" }];
  const edited = updatePlayers(next, roster);
  assert.deepEqual(edited.players.map(p => [p.name, p.points]), [["Maya", 2], ["Riley", 0], ["Sammy", 2]]);
  assert.deepEqual(edited.round, { ...next.round, guesses: { Maya: 3, new: 0, Sam: 5 } });
  assert.deepEqual(readTrip(JSON.stringify(edited)), edited);
  assert.deepEqual(updatePlayers(scored, roster).players, edited.players);
  const riding = { ...next, round: { ...next.round, phase: "ride" } };
  assert.equal(updatePlayers(riding, roster), riding);
});

test("the random draw can reach either end of the catalog and avoids a repeat across cycles", t => {
  const random = t.mock.method(Math, "random", () => 0);
  const fresh = newTrip(pair);
  assert.equal(beginRound(fresh).round.topic, 0);
  random.mock.mockImplementation(() => 1 - Number.EPSILON);
  assert.equal(beginDemoRound().round.topic, topics.length - 1);
  const allIds = topics.map((_, id) => id);
  const next = beginRound({ ...fresh, drawnTopics: allIds });
  assert.notEqual(next.round.topic, allIds.at(-1));
  assert.deepEqual(next.drawnTopics, [next.round.topic]);
});

test("every target appears once per cycle even when a trip is reloaded between miles", () => {
  assert.ok(topics.length >= 60);
  assert.equal(new Set(topics.map(([singular]) => singular)).size, topics.length);
  let trip = newTrip(pair);
  for (let cycle = 0; cycle < 2; cycle++) {
    const seen = new Set();
    for (let i = 0; i < topics.length; i++) {
      const next = beginRound(trip);
      const topic = next.round.topic;
      assert.equal(beginRound(next), next);
      assert.notEqual(topic, trip.last?.topic);
      assert.ok(!seen.has(topic));
      seen.add(topic);
      trip = readTrip(JSON.stringify(finishRound(ready(next, [1, 2], 1))));
      assert.equal(trip.last.topic, topic);
    }
    assert.equal(seen.size, topics.length);
  }
});

test("older saves retain their chosen targets, guesses and score history", () => {
  const old = beginRound(finishRound(ready(newTrip(pair), [2, 4], 4)));
  delete old.drawnTopics;
  old.last.topic = 3;
  old.round.topic = 7;
  const restored = readTrip(JSON.stringify(old));
  assert.deepEqual(restored.players, old.players);
  assert.deepEqual(restored.round, old.round);
  assert.deepEqual(restored.drawnTopics, [3, 7]);
  assert.equal(topics[restored.last.topic][1], "blue cars");
  assert.equal(topics[restored.round.topic][1], "cows");
  const next = beginRound(finishRound(ready(restored, [1, 2], 2)));
  assert.ok(![3, 7].includes(next.round.topic));
});
test("real trips start at zero and only a completed mile can be scored", () => {
  const t = newTrip(pair);
  assert.deepEqual(t.players.map(p => p.points), [0, 0]);
  const active = beginRound(t);
  assert.equal(finishRound(active), active);
  active.round.phase = "count";
  assert.equal(finishRound(active), active);
  assert.equal(readTrip(JSON.stringify(active)), null);
});
test("the ride clicker survives reload, respects both bounds and resets for the next mile", () => {
  const guess = beginRound(newTrip(pair));
  assert.equal(changeSightingCount(guess, 1), guess);
  const ride = { ...guess, round: { ...guess.round, phase: "ride", meters: 300 } };
  assert.equal(changeSightingCount(ride, -1), ride);
  const first = changeSightingCount(ride, 1);
  assert.equal(ride.round.actual, 0);
  const saved = readTrip(JSON.stringify(changeSightingCount(first, 1)));
  assert.equal(saved.round.actual, 2);
  assert.equal(saved.round.meters, 300);
  const zero = changeSightingCount(changeSightingCount(saved, -1), -1);
  assert.equal(zero.round.actual, 0);
  assert.equal(zero.round.usedClicker, true);
  const full = { ...ride, round: { ...ride.round, actual: 999 } };
  assert.equal(changeSightingCount(full, 1), full);
  const end = { ...saved, round: { ...saved.round, phase: "count", meters: MILE_METERS } };
  assert.equal(changeSightingCount(end, 1), end);
  const scored = finishRound(end);
  assert.equal(scored.last.actual, 2);
  const next = beginRound(scored);
  assert.equal(next.round.actual, 0);
  assert.ok(!next.round.usedClicker);
});
test("the sample mile reveals sightings, awards points, and can be played again", () => {
  const demo = beginDemoRound();
  assert.equal(beginDemoRound(demo), demo);
  assert.deepEqual([0, .25, .50, .75, 1].map(miles => demoSightings(miles * MILE_METERS)), [0, 1, 2, 3, 4]);
  const count = { ...demo.round, phase: "count", meters: MILE_METERS, actual: demoSightings(MILE_METERS) };
  const result = finishRound({ ...demo, round: count });
  assert.deepEqual(result.players.map(p => [p.name, p.points]), [["Maya", 2], ["Leo", 0]]);
  const next = beginDemoRound(readTrip(JSON.stringify(result)));
  assert.equal(next.completed, 1);
  assert.equal(next.round.phase, "guess");
  assert.equal(next.round.meters, 0);
  assert.deepEqual(next.players, result.players);
  assert.deepEqual(Object.values(beginRound(newTrip(pair)).round.guesses), [0, 0]);
});
test("exact and equally close winners each score once, with totals surviving reload", () => {
  const empty = newTrip(["Maya","Leo","Sam"].map((name, i) => ({id: String(i), name})));
  const first = finishRound(ready(empty, [4,3,4], 4));
  assert.deepEqual(first.players.map(p => p.points), [2,0,2]);
  assert.equal(finishRound(first), first);
  const second = finishRound(ready(readTrip(JSON.stringify(first)), [5,7,2], 6));
  assert.deepEqual(second.players.map(p => p.points), [3,1,2]);
  const third = finishRound(ready(second, [1,0,2], 0));
  assert.deepEqual(third.players.map(p => p.points), [3,3,2]);
  assert.equal(third.completed, 3);
  assert.equal(third.last.actual, 0);
  assert.deepEqual(readTrip(JSON.stringify(third)), third);
});

test("final standings use cumulative totals, give equal scores the same place and preserve roster order", () => {
  const players = ["Kai", "Luz", "Sam", "Bea"].map(name => ({ id: name, name }));
  const first = finishRound(ready(newTrip(players), [0, 2, 1, 3], 2));
  const places = trip => finalStandings(trip.players).map(p => [p.name, p.points, p.place]);
  assert.deepEqual(places(first), [["Luz", 2, 1], ["Kai", 0, 2], ["Sam", 0, 2], ["Bea", 0, 2]]);
  const second = finishRound(ready(first, [7, 6, 7, 6], 7));
  const ended = endTrip(second);
  assert.deepEqual(places(ended), [["Kai", 2, 1], ["Luz", 2, 1], ["Sam", 2, 1], ["Bea", 0, 4]]);
  assert.deepEqual(first.players.map(p => p.name), players.map(p => p.name));
  assert.equal(second.ended, false);
  assert.deepEqual(readTrip(JSON.stringify(ended)), ended);
  assert.equal(endTrip(ended), ended);
  assert.equal(beginRound(ended), ended);
  assert.equal(beginDemoRound(ended), ended);
});

test("ending an older trip mid-mile keeps earned points and closes the unfinished round", () => {
  const scored = finishRound(ready(newTrip(pair), [2, 4], 2));
  const old = beginRound(scored);
  delete old.ended;
  const restored = readTrip(JSON.stringify(old));
  assert.equal(restored.ended, false);
  const ended = endTrip(restored);
  assert.equal(ended.ended, true);
  assert.equal(ended.round, null);
  assert.equal(ended.completed, 1);
  assert.deepEqual(ended.last, scored.last);
  assert.deepEqual(ended.players, scored.players);
  const fresh = newTrip(ended.players, ended.chime);
  assert.equal(fresh.ended, false);
  const earlyFinish = endTrip(beginRound(fresh));
  assert.deepEqual(finalStandings(earlyFinish.players).map(p => [p.place, p.points]), [[1, 0], [1, 0]]);
  assert.deepEqual(readTrip(JSON.stringify(earlyFinish)), earlyFinish);
});
