export interface LatLng {
  lat: number;
  lng: number;
}

export interface GpsReading {
  lat: number;
  lng: number;
  accuracy: number;
  altitude: number | null;
  altitudeAccuracy: number | null;
  heading: number | null;
  speed: number | null; // meters per second
  timestamp: number;
}

export interface TrackPoint {
  lat: number;
  lng: number;
  altitude: number | null;
  speed: number | null;
  accuracy: number;
  timestamp: number;
}

export interface SavedTrack {
  id: string;
  name: string;
  createdAt: number;
  durationMs: number;
  distanceMeters: number;
  maxSpeedMps: number;
  avgSpeedMps: number;
  points: TrackPoint[];
}

export type WaypointCategory = 'Favorite' | 'Parking' | 'Trail' | 'Meeting';

export interface Waypoint {
  id: string;
  name: string;
  note: string;
  category: WaypointCategory;
  lat: number;
  lng: number;
  createdAt: number;
}

export type UnitSystem = 'metric' | 'imperial';
export type CoordFormat = 'dd' | 'dms';
export type MapLayerType = 'roadmap' | 'hybrid' | 'terrain';
export type MapProvider = 'google' | 'free';
export type SidebarTab = 'navigate' | 'track' | 'pins';
export type GpsStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'error';
export type RecordingStatus = 'idle' | 'recording' | 'paused';

export type RouteTravelMode = 'DRIVING' | 'WALKING' | 'BICYCLING' | 'TRANSIT';

export interface RouteEndpoint {
  label: string;
  location: LatLng;
  source: 'gps' | 'search' | 'pin' | 'map';
}

export interface RouteStepInfo {
  instructions: string;
  distanceMeters: number;
  durationMillis: number;
  maneuver: string | null;
}

export interface ActiveRouteSummary {
  distanceMeters: number;
  durationMillis: number;
  steps: RouteStepInfo[];
  path: LatLng[];
  originLabel: string;
  destinationLabel: string;
  travelMode: RouteTravelMode;
}

export interface MockGpsConfig {
  lat: number;
  lng: number;
  altitude: number | null;
  heading: number;
  speedMps: number;
  accuracy: number;
}
