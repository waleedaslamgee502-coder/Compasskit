import {useEffect, useRef} from 'react';
import {useMap, useMapsLibrary} from '@vis.gl/react-google-maps';
import {
  ActiveRouteSummary,
  GpsReading,
  RouteEndpoint,
  RouteStepInfo,
  RouteTravelMode,
  SavedTrack,
  TrackPoint,
} from '../types/gps';
import {isQuotaError} from '../utils/geo';

interface RouteLayerProps {
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  travelMode: RouteTravelMode;
  routeVersion: number;
  gpsReading: GpsReading | null;
  recordedPoints: TrackPoint[];
  viewedTrack: SavedTrack | null;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  onRouteSummary: (summary: ActiveRouteSummary | null) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function serializeEndpoint(ep: RouteEndpoint | null): string {
  if (!ep) return '';
  return `${ep.location.lat.toFixed(6)},${ep.location.lng.toFixed(6)}`;
}

function extractRouteSteps(route: google.maps.routes.Route): RouteStepInfo[] {
  const legs = route.legs ?? [];
  const extracted: RouteStepInfo[] = [];

  for (const leg of legs) {
    const steps = leg.steps ?? [];
    for (const step of steps) {
      const rawStep = step as unknown as {
        instructions?: string;
        distanceMeters?: number;
        staticDurationMillis?: number;
        durationMillis?: number;
        maneuver?: string;
      };
      const text = (rawStep.instructions ?? '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;
      extracted.push({
        instructions: text,
        distanceMeters: rawStep.distanceMeters ?? 0,
        durationMillis:
          rawStep.durationMillis ?? rawStep.staticDurationMillis ?? 0,
        maneuver: rawStep.maneuver ?? null,
      });
    }
  }
  return extracted;
}

/**
 * Renders live routes via the modern Route.computeRoutes SDK method, the live
 * GPS accuracy radius circle, active breadcrumb recording path, and any viewed
 * saved GPX track polyline. All imperative overlays stay inside useRef.
 */
export function RouteLayer({
  origin,
  destination,
  travelMode,
  routeVersion,
  gpsReading,
  recordedPoints,
  viewedTrack,
  onRouteLoadingChange,
  onRouteError,
  onRouteSummary,
}: RouteLayerProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);

  const accuracyCircleRef = useRef<google.maps.Circle | null>(null);
  const liveTrackPolylineRef = useRef<google.maps.Polyline | null>(null);
  const viewedTrackPolylineRef = useRef<google.maps.Polyline | null>(null);

  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onLoadingRef = useRef(onRouteLoadingChange);
  const onErrorRef = useRef(onRouteError);
  const onSummaryRef = useRef(onRouteSummary);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    onLoadingRef.current = onRouteLoadingChange;
    onErrorRef.current = onRouteError;
    onSummaryRef.current = onRouteSummary;
  });

  const originKey = serializeEndpoint(origin);
  const destinationKey = serializeEndpoint(destination);

  // 1. Compute & draw modern route via routesLib.Route.computeRoutes
  useEffect(() => {
    if (!originKey || !destinationKey) {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onLoadingRef.current(false);
      onErrorRef.current(null);
      onSummaryRef.current(null);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${destinationKey}:${travelMode}:${routeVersion}`;
    if (lastFetchedKeyRef.current === requestKey) {
      routePolylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    const currentOrigin = originRef.current;
    const currentDest = destinationRef.current;
    if (!currentOrigin || !currentDest) return;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: currentOrigin.location,
        destination: currentDest.location,
        travelMode,
        fields: [
          'path',
          'distanceMeters',
          'durationMillis',
          'viewport',
          'legs',
        ],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = {key: requestKey, promise: activePromise};
    }

    onErrorRef.current(null);
    onLoadingRef.current(true);

    activePromise
      .then(({routes}) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);

        if (!routes || routes.length === 0) {
          onSummaryRef.current(null);
          onErrorRef.current('No route found between these points.');
          return;
        }

        const primaryRoute = routes[0];
        const normalizedPath = (primaryRoute.path ?? []).map((pt) => {
          const raw = pt as unknown as
            | {lat: () => number; lng: () => number}
            | {lat: number; lng: number};
          return {
            lat: typeof raw.lat === 'function' ? raw.lat() : raw.lat,
            lng: typeof raw.lng === 'function' ? raw.lng() : raw.lng,
          };
        });

        let newPolylines: google.maps.Polyline[] = [];
        if (typeof primaryRoute.createPolylines === 'function') {
          newPolylines = primaryRoute.createPolylines() ?? [];
        }
        if (newPolylines.length === 0 && normalizedPath.length >= 2) {
          newPolylines = [new google.maps.Polyline({path: normalizedPath})];
        }
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#0d6efd',
            strokeWeight: 6,
            strokeOpacity: 0.92,
            zIndex: 20,
          });
          polyline.setMap(map);
        });
        routePolylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, {
            top: 72,
            right: 72,
            bottom: 72,
            left: 420,
          });
        }

        onSummaryRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          steps: extractRouteSteps(primaryRoute),
          path: normalizedPath,
          originLabel: originRef.current?.label ?? 'Start',
          destinationLabel: destinationRef.current?.label ?? 'Destination',
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        onLoadingRef.current(false);
        onSummaryRef.current(null);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Error computing routes:', err);
        onErrorRef.current(
          'Unable to calculate route for this mode or location.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, travelMode, routeVersion]);

  // 2. Live GPS accuracy circle
  useEffect(() => {
    if (!map || !gpsReading) {
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.setMap(null);
      }
      return;
    }

    const radius = Math.min(Math.max(gpsReading.accuracy, 4), 2500);
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = new google.maps.Circle({
        map,
        center: {lat: gpsReading.lat, lng: gpsReading.lng},
        radius,
        fillColor: '#0d6efd',
        fillOpacity: 0.11,
        strokeColor: '#0d6efd',
        strokeOpacity: 0.35,
        strokeWeight: 1,
        clickable: false,
        zIndex: 5,
      });
    } else {
      accuracyCircleRef.current.setMap(map);
      accuracyCircleRef.current.setOptions({
        fillColor: '#0d6efd',
        strokeColor: '#0d6efd',
        strokeOpacity: 0.35,
      });
      accuracyCircleRef.current.setCenter({
        lat: gpsReading.lat,
        lng: gpsReading.lng,
      });
      accuracyCircleRef.current.setRadius(radius);
    }
  }, [map, gpsReading]);

  // 3. Active recorded breadcrumb polyline
  useEffect(() => {
    if (!map || recordedPoints.length < 2) {
      if (liveTrackPolylineRef.current) {
        liveTrackPolylineRef.current.setMap(null);
      }
      return;
    }

    const path = recordedPoints.map((pt) => ({lat: pt.lat, lng: pt.lng}));
    if (!liveTrackPolylineRef.current) {
      liveTrackPolylineRef.current = new google.maps.Polyline({
        map,
        path,
        strokeColor: '#dc2626',
        strokeWeight: 4,
        strokeOpacity: 0.9,
        zIndex: 30,
      });
    } else {
      liveTrackPolylineRef.current.setMap(map);
      liveTrackPolylineRef.current.setPath(path);
    }
  }, [map, recordedPoints]);

  // 4. Saved track replay polyline
  useEffect(() => {
    if (!map || !viewedTrack || viewedTrack.points.length < 2) {
      if (viewedTrackPolylineRef.current) {
        viewedTrackPolylineRef.current.setMap(null);
      }
      return;
    }

    const path = viewedTrack.points.map((pt) => ({lat: pt.lat, lng: pt.lng}));
    if (!viewedTrackPolylineRef.current) {
      viewedTrackPolylineRef.current = new google.maps.Polyline({
        map,
        path,
        strokeColor: '#0f766e',
        strokeWeight: 4.5,
        strokeOpacity: 0.92,
        zIndex: 25,
      });
    } else {
      viewedTrackPolylineRef.current.setMap(map);
      viewedTrackPolylineRef.current.setPath(path);
    }

    const bounds = new google.maps.LatLngBounds();
    path.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, {
      top: 72,
      right: 72,
      bottom: 72,
      left: 420,
    });
  }, [map, viewedTrack]);

  // Clean up all imperative overlays on unmount
  useEffect(() => {
    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
      accuracyCircleRef.current?.setMap(null);
      accuracyCircleRef.current = null;
      liveTrackPolylineRef.current?.setMap(null);
      liveTrackPolylineRef.current = null;
      viewedTrackPolylineRef.current?.setMap(null);
      viewedTrackPolylineRef.current = null;
    };
  }, []);

  return null;
}
