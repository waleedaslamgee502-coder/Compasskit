import {useCallback, useEffect, useRef, useState} from 'react';
import {
  GpsReading,
  GpsStatus,
  LatLng,
  MockGpsConfig,
  RecordingStatus,
  SavedTrack,
  TrackPoint,
} from '../types/gps';
import {
  bearingDegrees,
  destinationPoint,
  haversineDistanceMeters,
} from '../utils/geo';

interface UseGpsTrackerReturn {
  reading: GpsReading | null;
  status: GpsStatus;
  errorMessage: string | null;
  startGps: () => void;
  stopGps: () => void;
  // Mock location simulation
  isMockMode: boolean;
  mockConfig: MockGpsConfig;
  mockMoving: boolean;
  mockSimulatingRoute: boolean;
  enableMockMode: (initialLocation?: LatLng) => void;
  disableMockMode: () => void;
  setMockPosition: (
    coords: LatLng,
    options?: {
      altitude?: number | null;
      heading?: number;
      speedMps?: number;
      accuracy?: number;
    }
  ) => void;
  updateMockMotion: (patch: Partial<Pick<MockGpsConfig, 'heading' | 'speedMps' | 'altitude' | 'accuracy'>>) => void;
  toggleMockMovement: (moving?: boolean) => void;
  startRouteSimulation: (path: LatLng[]) => void;
  stopRouteSimulation: () => void;
  // Track recording
  recordingStatus: RecordingStatus;
  recordedPoints: TrackPoint[];
  elapsedMs: number;
  distanceMeters: number;
  maxSpeedMps: number;
  avgSpeedMps: number;
  startRecording: () => void;
  pauseRecording: () => void;
  resumeRecording: () => void;
  discardRecording: () => void;
  finalizeRecording: (name: string) => SavedTrack | null;
}

const MIN_POINT_DISTANCE_METERS = 3;
const MOCK_TICK_MS = 1000;

const DEFAULT_MOCK_CONFIG: MockGpsConfig = {
  lat: 37.7749,
  lng: -122.4194,
  altitude: 16,
  heading: 45,
  speedMps: 8.33, // ~30 km/h
  accuracy: 5,
};

/**
 * Manages live browser Geolocation tracking, optional client-side Mock GPS
 * simulation (manual teleport, heading/speed movement, route playback), and
 * real-time breadcrumb track recording.
 */
export function useGpsTracker(): UseGpsTrackerReturn {
  const [reading, setReading] = useState<GpsReading | null>(null);
  const [status, setStatus] = useState<GpsStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [isMockMode, setIsMockMode] = useState(false);
  const [mockConfig, setMockConfig] = useState<MockGpsConfig>(
    DEFAULT_MOCK_CONFIG
  );
  const [mockMoving, setMockMoving] = useState(false);
  const [mockSimulatingRoute, setMockSimulatingRoute] = useState(false);

  const [recordingStatus, setRecordingStatus] =
    useState<RecordingStatus>('idle');
  const [recordedPoints, setRecordedPoints] = useState<TrackPoint[]>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [maxSpeedMps, setMaxSpeedMps] = useState(0);

  const watchIdRef = useRef<number | null>(null);
  const recordingStatusRef = useRef<RecordingStatus>('idle');
  const segmentStartRef = useRef<number | null>(null);
  const accumulatedMsRef = useRef(0);
  const lastRecordedRef = useRef<TrackPoint | null>(null);
  const isMockModeRef = useRef(false);
  const mockConfigRef = useRef<MockGpsConfig>(DEFAULT_MOCK_CONFIG);
  const routeSimPathRef = useRef<LatLng[]>([]);
  const routeSimSegmentIndexRef = useRef(0);
  const routeSimSegmentDistRef = useRef(0);

  useEffect(() => {
    recordingStatusRef.current = recordingStatus;
  }, [recordingStatus]);

  useEffect(() => {
    isMockModeRef.current = isMockMode;
  }, [isMockMode]);

  useEffect(() => {
    mockConfigRef.current = mockConfig;
  }, [mockConfig]);

  const appendPointIfValid = useCallback((nextReading: GpsReading) => {
    if (recordingStatusRef.current !== 'recording') return;

    const candidate: TrackPoint = {
      lat: nextReading.lat,
      lng: nextReading.lng,
      altitude: nextReading.altitude,
      speed: nextReading.speed,
      accuracy: nextReading.accuracy,
      timestamp: nextReading.timestamp,
    };

    const prev = lastRecordedRef.current;
    if (prev) {
      const stepDist = haversineDistanceMeters(prev, candidate);
      if (stepDist < MIN_POINT_DISTANCE_METERS) return;
      setDistanceMeters((d) => d + stepDist);
    }

    lastRecordedRef.current = candidate;
    if (candidate.speed != null && Number.isFinite(candidate.speed)) {
      setMaxSpeedMps((curr) => Math.max(curr, candidate.speed ?? 0));
    }
    setRecordedPoints((pts) => [...pts, candidate]);
  }, []);

  const emitMockReading = useCallback(
    (cfg: MockGpsConfig) => {
      const next: GpsReading = {
        lat: cfg.lat,
        lng: cfg.lng,
        accuracy: cfg.accuracy,
        altitude: cfg.altitude,
        altitudeAccuracy: cfg.altitude != null ? 3 : null,
        heading: cfg.heading,
        speed: cfg.speedMps,
        timestamp: Date.now(),
      };
      setReading(next);
      setStatus('active');
      setErrorMessage(null);
      appendPointIfValid(next);
    },
    [appendPointIfValid]
  );

  const clearRealWatch = useCallback(() => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const stopGps = useCallback(() => {
    clearRealWatch();
    if (isMockModeRef.current) {
      setMockMoving(false);
      setMockSimulatingRoute(false);
      setIsMockMode(false);
    }
    setStatus('idle');
    setErrorMessage(null);
  }, [clearRealWatch]);

  const startGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setStatus('error');
      setErrorMessage('Geolocation is not supported by this browser.');
      return;
    }

    // Switching back to real GPS cleanly exits mock mode
    setMockMoving(false);
    setMockSimulatingRoute(false);
    setIsMockMode(false);
    clearRealWatch();

    setStatus('requesting');
    setErrorMessage(null);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        if (isMockModeRef.current) return;
        const next: GpsReading = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          altitude: pos.coords.altitude,
          altitudeAccuracy: pos.coords.altitudeAccuracy,
          heading: pos.coords.heading,
          speed: pos.coords.speed,
          timestamp: pos.timestamp,
        };
        setReading(next);
        setStatus('active');
        setErrorMessage(null);
        appendPointIfValid(next);
      },
      (err) => {
        if (isMockModeRef.current) return;
        if (err.code === err.PERMISSION_DENIED) {
          setStatus('denied');
          setErrorMessage(
            'Location permission denied. Allow location access in your browser, use Mock GPS, or search/tap the map to navigate.'
          );
          clearRealWatch();
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setStatus('error');
          setErrorMessage(
            'GPS position is currently unavailable. Try Mock GPS or pick a point on the map.'
          );
        } else {
          setStatus('error');
          setErrorMessage(
            'Location request timed out. Retrying, or switch to Mock GPS.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 2000,
        timeout: 15000,
      }
    );
  }, [appendPointIfValid, clearRealWatch]);

  const enableMockMode = useCallback(
    (initialLocation?: LatLng) => {
      clearRealWatch();
      setMockSimulatingRoute(false);
      setMockMoving(false);
      const nextCfg: MockGpsConfig = {
        ...mockConfigRef.current,
        lat: initialLocation?.lat ?? reading?.lat ?? mockConfigRef.current.lat,
        lng: initialLocation?.lng ?? reading?.lng ?? mockConfigRef.current.lng,
        altitude:
          reading?.altitude != null
            ? reading.altitude
            : mockConfigRef.current.altitude,
        heading:
          reading?.heading != null && Number.isFinite(reading.heading)
            ? Math.round(reading.heading)
            : mockConfigRef.current.heading,
      };
      mockConfigRef.current = nextCfg;
      setMockConfig(nextCfg);
      setIsMockMode(true);
      emitMockReading(nextCfg);
    },
    [clearRealWatch, emitMockReading, reading]
  );

  const disableMockMode = useCallback(() => {
    setMockMoving(false);
    setMockSimulatingRoute(false);
    setIsMockMode(false);
    setReading(null);
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const setMockPosition = useCallback(
    (
      coords: LatLng,
      options?: {
        altitude?: number | null;
        heading?: number;
        speedMps?: number;
        accuracy?: number;
      }
    ) => {
      clearRealWatch();
      const prev = mockConfigRef.current;
      const dist = haversineDistanceMeters(prev, coords);
      const computedHeading =
        options?.heading != null
          ? options.heading
          : dist > 1
            ? Math.round(bearingDegrees(prev, coords))
            : prev.heading;

      const nextCfg: MockGpsConfig = {
        lat: coords.lat,
        lng: coords.lng,
        altitude:
          options?.altitude !== undefined ? options.altitude : prev.altitude,
        heading: ((computedHeading % 360) + 360) % 360,
        speedMps:
          options?.speedMps != null
            ? Math.max(0, options.speedMps)
            : prev.speedMps,
        accuracy:
          options?.accuracy != null
            ? Math.max(1, options.accuracy)
            : prev.accuracy,
      };

      mockConfigRef.current = nextCfg;
      setMockConfig(nextCfg);
      setIsMockMode(true);
      emitMockReading(nextCfg);
    },
    [clearRealWatch, emitMockReading]
  );

  const updateMockMotion = useCallback(
    (
      patch: Partial<
        Pick<MockGpsConfig, 'heading' | 'speedMps' | 'altitude' | 'accuracy'>
      >
    ) => {
      const prev = mockConfigRef.current;
      const nextCfg: MockGpsConfig = {
        ...prev,
        ...(patch.heading != null
          ? {heading: ((Math.round(patch.heading) % 360) + 360) % 360}
          : {}),
        ...(patch.speedMps != null
          ? {speedMps: Math.max(0, patch.speedMps)}
          : {}),
        ...(patch.altitude !== undefined ? {altitude: patch.altitude} : {}),
        ...(patch.accuracy != null
          ? {accuracy: Math.max(1, patch.accuracy)}
          : {}),
      };
      mockConfigRef.current = nextCfg;
      setMockConfig(nextCfg);
      if (isMockModeRef.current) {
        emitMockReading(nextCfg);
      }
    },
    [emitMockReading]
  );

  const toggleMockMovement = useCallback(
    (moving?: boolean) => {
      if (!isMockModeRef.current) {
        enableMockMode();
      }
      setMockSimulatingRoute(false);
      setMockMoving((curr) => (moving !== undefined ? moving : !curr));
    },
    [enableMockMode]
  );

  const startRouteSimulation = useCallback(
    (path: LatLng[]) => {
      if (path.length < 2) return;
      clearRealWatch();
      routeSimPathRef.current = path;
      routeSimSegmentIndexRef.current = 0;
      routeSimSegmentDistRef.current = 0;

      const initialHeading = Math.round(bearingDegrees(path[0], path[1]));
      const nextCfg: MockGpsConfig = {
        ...mockConfigRef.current,
        lat: path[0].lat,
        lng: path[0].lng,
        heading: initialHeading,
      };
      mockConfigRef.current = nextCfg;
      setMockConfig(nextCfg);
      setIsMockMode(true);
      setMockMoving(true);
      setMockSimulatingRoute(true);
      emitMockReading(nextCfg);
    },
    [clearRealWatch, emitMockReading]
  );

  const stopRouteSimulation = useCallback(() => {
    setMockSimulatingRoute(false);
    setMockMoving(false);
  }, []);

  // Mock movement interval tick (free heading movement or active route playback)
  useEffect(() => {
    if (!isMockMode || !mockMoving) return;

    const id = window.setInterval(() => {
      const cfg = mockConfigRef.current;
      const stepMeters = Math.max(0.5, cfg.speedMps * (MOCK_TICK_MS / 1000));

      if (mockSimulatingRoute && routeSimPathRef.current.length >= 2) {
        const path = routeSimPathRef.current;
        let idx = routeSimSegmentIndexRef.current;
        let segProgress = routeSimSegmentDistRef.current + stepMeters;
        let finished = false;

        while (idx < path.length - 1) {
          const segLen = haversineDistanceMeters(path[idx], path[idx + 1]);
          if (segLen <= 0.01) {
            idx += 1;
            continue;
          }
          if (segProgress < segLen) {
            const frac = segProgress / segLen;
            const lat = path[idx].lat + (path[idx + 1].lat - path[idx].lat) * frac;
            const lng = path[idx].lng + (path[idx + 1].lng - path[idx].lng) * frac;
            const heading = Math.round(bearingDegrees(path[idx], path[idx + 1]));
            routeSimSegmentIndexRef.current = idx;
            routeSimSegmentDistRef.current = segProgress;
            const nextCfg: MockGpsConfig = {
              ...cfg,
              lat,
              lng,
              heading,
            };
            mockConfigRef.current = nextCfg;
            setMockConfig(nextCfg);
            emitMockReading(nextCfg);
            return;
          }
          segProgress -= segLen;
          idx += 1;
        }

        // Reached destination
        const end = path[path.length - 1];
        const prev = path[path.length - 2];
        const finalHeading = Math.round(bearingDegrees(prev, end));
        const endCfg: MockGpsConfig = {
          ...cfg,
          lat: end.lat,
          lng: end.lng,
          heading: finalHeading,
          speedMps: 0,
        };
        mockConfigRef.current = endCfg;
        setMockConfig(endCfg);
        emitMockReading(endCfg);
        finished = true;
        if (finished) {
          setMockSimulatingRoute(false);
          setMockMoving(false);
        }
        return;
      }

      // Free movement along heading
      const nextPt = destinationPoint(
        {lat: cfg.lat, lng: cfg.lng},
        cfg.heading,
        stepMeters
      );
      const nextCfg: MockGpsConfig = {
        ...cfg,
        lat: nextPt.lat,
        lng: nextPt.lng,
      };
      mockConfigRef.current = nextCfg;
      setMockConfig(nextCfg);
      emitMockReading(nextCfg);
    }, MOCK_TICK_MS);

    return () => window.clearInterval(id);
  }, [emitMockReading, isMockMode, mockMoving, mockSimulatingRoute]);

  // Timer tick while actively recording
  useEffect(() => {
    if (recordingStatus !== 'recording') return;
    const id = window.setInterval(() => {
      const activeSegment =
        segmentStartRef.current != null
          ? Date.now() - segmentStartRef.current
          : 0;
      setElapsedMs(accumulatedMsRef.current + activeSegment);
    }, 500);
    return () => window.clearInterval(id);
  }, [recordingStatus]);

  // Clean up watcher on unmount
  useEffect(() => {
    return () => {
      clearRealWatch();
    };
  }, [clearRealWatch]);

  const startRecording = useCallback(() => {
    if (!isMockModeRef.current && status !== 'active' && status !== 'requesting') {
      startGps();
    }
    accumulatedMsRef.current = 0;
    segmentStartRef.current = Date.now();
    lastRecordedRef.current = null;
    setElapsedMs(0);
    setDistanceMeters(0);
    setMaxSpeedMps(0);

    if (reading) {
      const initialPoint: TrackPoint = {
        lat: reading.lat,
        lng: reading.lng,
        altitude: reading.altitude,
        speed: reading.speed,
        accuracy: reading.accuracy,
        timestamp: reading.timestamp,
      };
      lastRecordedRef.current = initialPoint;
      setRecordedPoints([initialPoint]);
      if (reading.speed != null && Number.isFinite(reading.speed)) {
        setMaxSpeedMps(Math.max(0, reading.speed));
      }
    } else {
      setRecordedPoints([]);
    }
    setRecordingStatus('recording');
  }, [reading, startGps, status]);

  const pauseRecording = useCallback(() => {
    if (recordingStatus !== 'recording') return;
    if (segmentStartRef.current != null) {
      accumulatedMsRef.current += Date.now() - segmentStartRef.current;
      segmentStartRef.current = null;
    }
    setElapsedMs(accumulatedMsRef.current);
    setRecordingStatus('paused');
  }, [recordingStatus]);

  const resumeRecording = useCallback(() => {
    if (recordingStatus !== 'paused') return;
    segmentStartRef.current = Date.now();
    setRecordingStatus('recording');
  }, [recordingStatus]);

  const discardRecording = useCallback(() => {
    accumulatedMsRef.current = 0;
    segmentStartRef.current = null;
    lastRecordedRef.current = null;
    setElapsedMs(0);
    setDistanceMeters(0);
    setMaxSpeedMps(0);
    setRecordedPoints([]);
    setRecordingStatus('idle');
  }, []);

  const finalizeRecording = useCallback(
    (name: string): SavedTrack | null => {
      const activeSegment =
        recordingStatus === 'recording' && segmentStartRef.current != null
          ? Date.now() - segmentStartRef.current
          : 0;
      const totalDuration = accumulatedMsRef.current + activeSegment;

      if (recordedPoints.length === 0) {
        discardRecording();
        return null;
      }

      const avgSpeed =
        totalDuration > 0 ? distanceMeters / (totalDuration / 1000) : 0;

      const track: SavedTrack = {
        id: `trk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim() || `Track ${new Date().toLocaleDateString()}`,
        createdAt: Date.now(),
        durationMs: totalDuration,
        distanceMeters,
        maxSpeedMps,
        avgSpeedMps: avgSpeed,
        points: recordedPoints,
      };

      discardRecording();
      return track;
    },
    [
      discardRecording,
      distanceMeters,
      maxSpeedMps,
      recordedPoints,
      recordingStatus,
    ]
  );

  const avgSpeedMps = elapsedMs > 0 ? distanceMeters / (elapsedMs / 1000) : 0;

  return {
    reading,
    status,
    errorMessage,
    startGps,
    stopGps,
    isMockMode,
    mockConfig,
    mockMoving,
    mockSimulatingRoute,
    enableMockMode,
    disableMockMode,
    setMockPosition,
    updateMockMotion,
    toggleMockMovement,
    startRouteSimulation,
    stopRouteSimulation,
    recordingStatus,
    recordedPoints,
    elapsedMs,
    distanceMeters,
    maxSpeedMps,
    avgSpeedMps,
    startRecording,
    pauseRecording,
    resumeRecording,
    discardRecording,
    finalizeRecording,
  };
}
