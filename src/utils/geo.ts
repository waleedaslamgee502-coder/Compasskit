import {
  CoordFormat,
  LatLng,
  SavedTrack,
  TrackPoint,
  UnitSystem,
  Waypoint,
} from '../types/gps';

const EARTH_RADIUS_METERS = 6371000;

export function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function toDegrees(rad: number): number {
  return (rad * 180) / Math.PI;
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function bearingDegrees(a: LatLng, b: LatLng): number {
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const dLng = toRadians(b.lng - a.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDegrees(Math.atan2(y, x)) + 360) % 360;
}

export function destinationPoint(
  origin: LatLng,
  bearingDeg: number,
  distanceMeters: number
): LatLng {
  const angularDistance = distanceMeters / EARTH_RADIUS_METERS;
  const bearing = toRadians(bearingDeg);
  const lat1 = toRadians(origin.lat);
  const lng1 = toRadians(origin.lng);

  const sinLat2 =
    Math.sin(lat1) * Math.cos(angularDistance) +
    Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing);
  const lat2 = Math.asin(Math.max(-1, Math.min(1, sinLat2)));
  const lng2 =
    lng1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
      Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
    );

  // Normalize longitude into [-180, 180]
  const normalizedLng = ((toDegrees(lng2) + 540) % 360) - 180;
  return {
    lat: Math.max(-85, Math.min(85, toDegrees(lat2))),
    lng: normalizedLng,
  };
}

export function calculateTrackDistance(points: TrackPoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total;
}

export function formatCardinal(headingDeg: number | null): string {
  if (headingDeg == null || Number.isNaN(headingDeg)) return '--';
  const normalized = ((headingDeg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(normalized / 45) % 8;
  return dirs[idx];
}

function toDms(value: number, positive: string, negative: string): string {
  const dir = value >= 0 ? positive : negative;
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = (minFloat - min) * 60;
  return `${deg}°${String(min).padStart(2, '0')}'${sec
    .toFixed(1)
    .padStart(4, '0')}"${dir}`;
}

export function formatCoordinatePair(
  lat: number,
  lng: number,
  format: CoordFormat
): string {
  if (format === 'dms') {
    return `${toDms(lat, 'N', 'S')}, ${toDms(lng, 'E', 'W')}`;
  }
  return `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
}

export function formatSingleCoord(
  value: number,
  axis: 'lat' | 'lng',
  format: CoordFormat
): string {
  if (format === 'dms') {
    return axis === 'lat'
      ? toDms(value, 'N', 'S')
      : toDms(value, 'E', 'W');
  }
  return value.toFixed(6);
}

export function formatDistance(meters: number, units: UnitSystem): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 m';
  if (units === 'imperial') {
    const miles = meters / 1609.344;
    if (miles >= 0.1) {
      return `${miles >= 10 ? miles.toFixed(1) : miles.toFixed(2)} mi`;
    }
    const feet = meters * 3.28084;
    return `${Math.round(feet)} ft`;
  }
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${km >= 10 ? km.toFixed(1) : km.toFixed(2)} km`;
  }
  return `${Math.round(meters)} m`;
}

export function formatSpeed(
  metersPerSecond: number | null,
  units: UnitSystem
): {value: string; unit: string} {
  if (metersPerSecond == null || Number.isNaN(metersPerSecond) || metersPerSecond < 0) {
    return {value: '0.0', unit: units === 'imperial' ? 'mph' : 'km/h'};
  }
  const factor = units === 'imperial' ? 2.236936 : 3.6;
  return {
    value: (metersPerSecond * factor).toFixed(1),
    unit: units === 'imperial' ? 'mph' : 'km/h',
  };
}

export function formatElevation(
  meters: number | null,
  units: UnitSystem
): string {
  if (meters == null || Number.isNaN(meters)) return '--';
  if (units === 'imperial') {
    return `${Math.round(meters * 3.28084)} ft`;
  }
  return `${Math.round(meters)} m`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatEtaDuration(ms: number): string {
  const totalMinutes = Math.max(1, Math.round(ms / 60000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0) {
    return `${hours} hr ${minutes} min`;
  }
  return `${totalMinutes} min`;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildTrackGpx(track: SavedTrack): string {
  const trkpts = track.points
    .map((pt) => {
      const ele =
        pt.altitude != null ? `<ele>${pt.altitude.toFixed(1)}</ele>` : '';
      const time = `<time>${new Date(pt.timestamp).toISOString()}</time>`;
      return `      <trkpt lat="${pt.lat.toFixed(6)}" lon="${pt.lng.toFixed(6)}">${ele}${time}</trkpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CompassKit GPS" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${escapeXml(track.name)}</name>
    <time>${new Date(track.createdAt).toISOString()}</time>
  </metadata>
  <trk>
    <name>${escapeXml(track.name)}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
}

export function buildWaypointsGpx(waypoints: Waypoint[]): string {
  const wpts = waypoints
    .map((wp) => {
      const desc = wp.note ? `<desc>${escapeXml(wp.note)}</desc>` : '';
      const type = `<type>${escapeXml(wp.category)}</type>`;
      const time = `<time>${new Date(wp.createdAt).toISOString()}</time>`;
      return `  <wpt lat="${wp.lat.toFixed(6)}" lon="${wp.lng.toFixed(6)}">
    <name>${escapeXml(wp.name)}</name>
    ${desc}
    ${type}
    ${time}
  </wpt>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="CompassKit GPS" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>CompassKit Waypoints</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
${wpts}
</gpx>`;
}

export function downloadGpxFile(filename: string, xmlContent: string): void {
  const safeName = filename
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'compasskit-export';
  const blob = new Blob([xmlContent], {type: 'application/gpx+xml;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.gpx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const WAYPOINTS_STORAGE_KEY = 'compasskit_waypoints_v1';
const TRACKS_STORAGE_KEY = 'compasskit_tracks_v1';
const PREFS_STORAGE_KEY = 'compasskit_prefs_v1';

export interface GpsPrefs {
  units: UnitSystem;
  coordFormat: CoordFormat;
}

export function loadStoredWaypoints(): Waypoint[] {
  try {
    const raw = window.localStorage.getItem(WAYPOINTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Waypoint =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        typeof item.lat === 'number' &&
        Number.isFinite(item.lat) &&
        typeof item.lng === 'number' &&
        Number.isFinite(item.lng)
    );
  } catch {
    return [];
  }
}

export function saveStoredWaypoints(waypoints: Waypoint[]): void {
  try {
    window.localStorage.setItem(WAYPOINTS_STORAGE_KEY, JSON.stringify(waypoints));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStoredTracks(): SavedTrack[] {
  try {
    const raw = window.localStorage.getItem(TRACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedTrack =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.points)
    );
  } catch {
    return [];
  }
}

export function saveStoredTracks(tracks: SavedTrack[]): void {
  try {
    window.localStorage.setItem(TRACKS_STORAGE_KEY, JSON.stringify(tracks));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadStoredPrefs(): GpsPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return {units: 'metric', coordFormat: 'dd'};
    const parsed = JSON.parse(raw);
    return {
      units: parsed?.units === 'imperial' ? 'imperial' : 'metric',
      coordFormat: parsed?.coordFormat === 'dms' ? 'dms' : 'dd',
    };
  } catch {
    return {units: 'metric', coordFormat: 'dd'};
  }
}

export function saveStoredPrefs(prefs: GpsPrefs): void {
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function isQuotaError(err: unknown): boolean {
  if (!err) return false;
  let text = '';
  try {
    text =
      typeof err === 'string'
        ? err
        : err instanceof Error
          ? `${err.name} ${err.message}`
          : JSON.stringify(err) ?? '';
  } catch {
    text = '';
  }
  return (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    text.includes('429')
  );
}
