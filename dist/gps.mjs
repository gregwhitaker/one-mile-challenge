export const MILE_METERS = 1609.344;
const EARTH_RADIUS_METERS = 6371008.8;
const MAX_ACCURACY = 50;
const MAX_SAMPLE_AGE_MS = 15000;
const MAX_GAP_MS = 45000;
const MAX_ROAD_SPEED = 75; // m/s, with an additional allowance for GPS uncertainty.
const radians = degrees => degrees * Math.PI / 180;

export function segmentMeters(a, b) {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(Math.min(1, h)));
}

// Coordinates live only in this object. A new watch always takes a new starting fix.
export class MileMeter {
  constructor(meters = 0, startedAt = Date.now()) {
    this.meters = meters;
    this.startedAt = startedAt;
    this.latestTime = -Infinity;
    this.breakContinuity();
  }

  breakContinuity() {
    this.anchor = null;
    this.previous = null;
    this.interrupted = false;
  }

  noteUnavailable() { this.interrupted = true; }

  accept(position, now = Date.now()) {
    if (this.meters >= MILE_METERS) return "finished";
    const coords = position?.coords;
    const time = position?.timestamp;
    if (!Number.isFinite(time) || time <= this.latestTime || time < this.startedAt - 2000 ||
        time < now - MAX_SAMPLE_AGE_MS || time > now + 2000) return "ignored";
    this.latestTime = time;
    if (!coords || !Number.isFinite(coords.latitude) || Math.abs(coords.latitude) > 90 ||
        !Number.isFinite(coords.longitude) || Math.abs(coords.longitude) > 180 ||
        !Number.isFinite(coords.accuracy) || coords.accuracy < 0 || coords.accuracy > MAX_ACCURACY) {
      this.breakContinuity();
      return "weak";
    }

    const fix = { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time };
    const previous = this.previous;
    // Some providers report unavailability immediately before delivering a good fix.
    // Only bridge such an interruption when both trusted readings are close in time.
    const allowedGap = this.interrupted ? 5000 : MAX_GAP_MS;
    this.interrupted = false;
    if (!previous || time - previous.time > allowedGap) {
      this.previous = this.anchor = fix;
      return "locked";
    }
    const seconds = (time - previous.time) / 1000;
    const uncertainty = previous.accuracy + fix.accuracy;
    if (segmentMeters(previous, fix) > MAX_ROAD_SPEED * seconds + Math.max(6, uncertainty)) {
      this.breakContinuity();
      return "reacquiring";
    }
    this.previous = fix;
    const distance = segmentMeters(this.anchor, fix);
    // Retain the anchor across small movements so slow, genuine travel eventually counts.
    const noiseFloor = Math.max(4, this.anchor.accuracy + fix.accuracy);
    if (distance <= noiseFloor) return "locked";
    this.anchor = fix;
    this.meters = Math.min(MILE_METERS, this.meters + distance);
    return this.meters === MILE_METERS ? "finished" : "moved";
  }
}
