// Distances between localities. Coordinates are plain lat/lon numbers; the places are invented.

const EARTH_RADIUS_KM = 6371.0088;
const RAD = Math.PI / 180;

/** Great-circle distance in km (haversine). */
export function distanceKm(a, b) {
  const dLat = (b.lat - a.lat) * RAD;
  const dLon = (b.lon - a.lon) * RAD;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(s)));
}

/**
 * Bounding box around a point, used to skip far-away candidates before the exact distance check.
 * Slightly larger than the circle, never smaller.
 */
export function boundingBox(center, radiusKm) {
  const dLat = radiusKm / 111.32;
  const cos = Math.max(0.01, Math.cos(center.lat * RAD));
  const dLon = radiusKm / (111.32 * cos);
  return {
    minLat: center.lat - dLat,
    maxLat: center.lat + dLat,
    minLon: center.lon - dLon,
    maxLon: center.lon + dLon,
  };
}

export function inBox(point, box) {
  return point.lat >= box.minLat && point.lat <= box.maxLat && point.lon >= box.minLon && point.lon <= box.maxLon;
}

export function roundKm(km) {
  return km < 10 ? Math.round(km * 10) / 10 : Math.round(km);
}
