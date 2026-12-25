import {useEffect, useRef, useState} from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {Crosshair, Layers, Minus, Plus} from 'lucide-react';
import {
  ActiveRouteSummary,
  CoordFormat,
  GpsReading,
  LatLng,
  MapLayerType,
  RouteEndpoint,
  RouteStepInfo,
  RouteTravelMode,
  SavedTrack,
  TrackPoint,
  Waypoint,
} from '../types/gps';
import {formatCoordinatePair} from '../utils/geo';

interface FreeMapViewProps {
  mapLayer: MapLayerType;
  onChangeLayer: (layer: MapLayerType) => void;
  gpsReading: GpsReading | null;
  followGps: boolean;
  onToggleFollow: () => void;
  onUserDrag: () => void;
  onStartGps: () => void;
  focusTarget: LatLng | null;
  onFocusHandled: () => void;
  mapCenterRef: React.MutableRefObject<LatLng | null>;
  // Route
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  travelMode: RouteTravelMode;
  routeVersion: number;
  onRouteLoadingChange: (loading: boolean) => void;
  onRouteError: (error: string | null) => void;
  onRouteSummary: (summary: ActiveRouteSummary | null) => void;
  // Overlays & pins
  recordedPoints: TrackPoint[];
  viewedTrack: SavedTrack | null;
  droppedPin: LatLng | null;
  waypoints: Waypoint[];
  selectedWaypointId: string | null;
  coordFormat: CoordFormat;
  onMapClick: (loc: LatLng) => void;
  onCloseDroppedPin: () => void;
  onSelectWaypoint: (id: string | null) => void;
  onNavigateTo: (label: string, loc: LatLng, source: 'pin' | 'map') => void;
  onSaveDroppedPin: (loc: LatLng) => void;
  onMoveMockHere: (loc: LatLng) => void;
  onCopyCoords: (text: string) => void;
  onDeleteWaypoint: (id: string) => void;
}

const TILE_CONFIGS: Record<
  MapLayerType,
  {url: string; attribution: string; maxZoom: number}
> = {
  roadmap: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  },
  hybrid: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri, Maxar, Earthstar Geographics',
    maxZoom: 19,
  },
  terrain: {
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap, SRTM | OpenTopoMap',
    maxZoom: 17,
  },
};

const LAYER_OPTIONS: {id: MapLayerType; label: string}[] = [
  {id: 'roadmap', label: 'Map'},
  {id: 'hybrid', label: 'Satellite'},
  {id: 'terrain', label: 'Terrain'},
];

function osrmProfile(mode: RouteTravelMode): string {
  switch (mode) {
    case 'WALKING':
      return 'foot';
    case 'BICYCLING':
      return 'bike';
    default:
      return 'driving';
  }
}

function buildStepInstruction(step: {
  name?: string;
  maneuver?: {type?: string; modifier?: string};
}): string {
  const type = step.maneuver?.type ?? 'continue';
  const mod = step.maneuver?.modifier ?? '';
  const road = step.name?.trim();
  const action =
    type === 'depart'
      ? 'Start'
      : type === 'arrive'
        ? 'Arrive at destination'
        : type === 'turn'
          ? `Turn ${mod}`.trim()
          : type === 'roundabout' || type === 'rotary'
            ? 'Enter roundabout'
            : mod
              ? `Continue ${mod}`
              : 'Continue';
  if (type === 'arrive') return action;
  return road ? `${action} onto ${road}` : action;
}

function createGpsPuckIcon(heading: number | null): L.DivIcon {
  const hasHeading = heading != null && Number.isFinite(heading);
  const arrowHtml = hasHeading
    ? `<div style="position:absolute;inset:0;display:flex;align-items:flex-start;justify-content:center;transform:rotate(${heading}deg);">
        <div style="width:0;height:0;margin-top:-6px;border-left:7px solid transparent;border-right:7px solid transparent;border-bottom:12px solid rgba(13,110,253,0.72);"></div>
      </div>`
    : '';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:40px;height:40px;display:flex;align-items:center;justify-content:center;pointer-events:none;">
      ${arrowHtml}
      <div style="width:16px;height:16px;border-radius:9999px;background:#0d6efd;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>
    </div>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function createOriginIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="width:28px;height:28px;border-radius:9999px;background:#0d6efd;border:2px solid #ffffff;color:#ffffff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.35);">A</div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
}

function createDestinationIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="display:flex;flex-direction:column;align-items:center;">
      <div style="width:28px;height:28px;border-radius:9999px;background:#dc2626;border:2px solid #ffffff;color:#ffffff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(15,23,42,0.35);">B</div>
      <div style="width:0;height:0;margin-top:-2px;border-left:5px solid transparent;border-right:5px solid transparent;border-top:7px solid #dc2626;"></div>
    </div>`,
    iconSize: [28, 36],
    iconAnchor: [14, 34],
  });
}

function createWaypointIcon(selected: boolean): L.DivIcon {
  const bg = selected ? '#0f172a' : '#0f766e';
  return L.divIcon({
    className: '',
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:${bg};border:2px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);display:flex;align-items:center;justify-content:center;">
      <div style="width:7px;height:7px;border-radius:9999px;background:#ffffff;"></div>
    </div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function createDroppedPinIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    html: `<div style="width:16px;height:16px;border-radius:9999px;background:#0f172a;border:2px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
}

function buildPopupButton(
  label: string,
  styles: string,
  onClick: () => void
): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.style.cssText = styles;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  return btn;
}

/**
 * Fully free Leaflet + OpenStreetMap map view with Fake/Real GPS puck,
 * blue accuracy circle, OSRM routing, track replay, and saved waypoints.
 * Uses strictly non-Google tile, search, and routing sources.
 */
export function FreeMapView({
  mapLayer,
  onChangeLayer,
  gpsReading,
  followGps,
  onToggleFollow,
  onUserDrag,
  onStartGps,
  focusTarget,
  onFocusHandled,
  mapCenterRef,
  origin,
  destination,
  travelMode,
  routeVersion,
  onRouteLoadingChange,
  onRouteError,
  onRouteSummary,
  recordedPoints,
  viewedTrack,
  droppedPin,
  waypoints,
  selectedWaypointId,
  coordFormat,
  onMapClick,
  onCloseDroppedPin,
  onSelectWaypoint,
  onNavigateTo,
  onSaveDroppedPin,
  onMoveMockHere,
  onCopyCoords,
  onDeleteWaypoint,
}: FreeMapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const gpsMarkerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);
  const originMarkerRef = useRef<L.Marker | null>(null);
  const destMarkerRef = useRef<L.Marker | null>(null);
  const routePolylineRef = useRef<L.Polyline | null>(null);
  const liveTrackRef = useRef<L.Polyline | null>(null);
  const viewedTrackRef = useRef<L.Polyline | null>(null);
  const droppedPinMarkerRef = useRef<L.Marker | null>(null);
  const waypointMarkersRef = useRef<L.LayerGroup | null>(null);
  const hasCenteredInitialGpsRef = useRef(false);

  const [layersOpen, setLayersOpen] = useState(false);

  const onMapClickRef = useRef(onMapClick);
  const onUserDragRef = useRef(onUserDrag);
  const onFocusHandledRef = useRef(onFocusHandled);
  const onLoadingRef = useRef(onRouteLoadingChange);
  const onErrorRef = useRef(onRouteError);
  const onSummaryRef = useRef(onRouteSummary);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const onCloseDroppedPinRef = useRef(onCloseDroppedPin);
  const onSelectWaypointRef = useRef(onSelectWaypoint);
  const onNavigateToRef = useRef(onNavigateTo);
  const onSaveDroppedPinRef = useRef(onSaveDroppedPin);
  const onMoveMockHereRef = useRef(onMoveMockHere);
  const onCopyCoordsRef = useRef(onCopyCoords);
  const onDeleteWaypointRef = useRef(onDeleteWaypoint);
  const removingPinInternallyRef = useRef(false);

  useEffect(() => {
    onMapClickRef.current = onMapClick;
    onUserDragRef.current = onUserDrag;
    onFocusHandledRef.current = onFocusHandled;
    onLoadingRef.current = onRouteLoadingChange;
    onErrorRef.current = onRouteError;
    onSummaryRef.current = onRouteSummary;
    originRef.current = origin;
    destinationRef.current = destination;
    onCloseDroppedPinRef.current = onCloseDroppedPin;
    onSelectWaypointRef.current = onSelectWaypoint;
    onNavigateToRef.current = onNavigateTo;
    onSaveDroppedPinRef.current = onSaveDroppedPin;
    onMoveMockHereRef.current = onMoveMockHere;
    onCopyCoordsRef.current = onCopyCoords;
    onDeleteWaypointRef.current = onDeleteWaypoint;
  });

  // 1. Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter = mapCenterRef.current ?? {lat: 20, lng: 0};
    const initialZoom = mapCenterRef.current ? 13 : 3;

    const map = L.map(containerRef.current, {
      center: [initialCenter.lat, initialCenter.lng],
      zoom: initialZoom,
      zoomControl: false,
      attributionControl: true,
    });

    waypointMarkersRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onMapClickRef.current({lat: e.latlng.lat, lng: e.latlng.lng});
    });

    map.on('dragstart', () => {
      onUserDragRef.current();
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      mapCenterRef.current = {lat: c.lat, lng: c.lng};
    });

    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    if (resizeObserver && containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      window.clearTimeout(resizeTimer);
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      gpsMarkerRef.current = null;
      accuracyCircleRef.current = null;
      originMarkerRef.current = null;
      destMarkerRef.current = null;
      routePolylineRef.current = null;
      liveTrackRef.current = null;
      viewedTrackRef.current = null;
      droppedPinMarkerRef.current = null;
      waypointMarkersRef.current = null;
    };
  }, [mapCenterRef]);

  // 2. Switch free basemap tile layer and clamp zoom to supported range
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
      tileLayerRef.current = null;
    }

    const cfg = TILE_CONFIGS[mapLayer];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    if (map.getZoom() > cfg.maxZoom) {
      map.setZoom(cfg.maxZoom);
    }
  }, [mapLayer]);

  // 3. Live / Fake GPS puck + original blue accuracy circle
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!gpsReading) {
      gpsMarkerRef.current?.remove();
      gpsMarkerRef.current = null;
      accuracyCircleRef.current?.remove();
      accuracyCircleRef.current = null;
      return;
    }

    const pos: [number, number] = [gpsReading.lat, gpsReading.lng];
    const icon = createGpsPuckIcon(gpsReading.heading);

    if (!gpsMarkerRef.current) {
      gpsMarkerRef.current = L.marker(pos, {
        icon,
        zIndexOffset: 1000,
        interactive: false,
      }).addTo(map);
    } else {
      gpsMarkerRef.current.setLatLng(pos);
      gpsMarkerRef.current.setIcon(icon);
    }

    const radius = Math.min(Math.max(gpsReading.accuracy, 4), 2500);
    if (!accuracyCircleRef.current) {
      accuracyCircleRef.current = L.circle(pos, {
        radius,
        color: '#0d6efd',
        opacity: 0.35,
        weight: 1,
        fillColor: '#0d6efd',
        fillOpacity: 0.11,
        interactive: false,
      }).addTo(map);
    } else {
      accuracyCircleRef.current.setLatLng(pos);
      accuracyCircleRef.current.setRadius(radius);
    }

    if (!hasCenteredInitialGpsRef.current) {
      hasCenteredInitialGpsRef.current = true;
      map.setView(pos, Math.max(map.getZoom(), 15));
    } else if (followGps) {
      map.panTo(pos, {animate: true});
    }
  }, [followGps, gpsReading]);

  // 4. Explicit focus target
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.setView([focusTarget.lat, focusTarget.lng], Math.max(map.getZoom(), 15), {
      animate: true,
    });
    onFocusHandledRef.current();
  }, [focusTarget]);

  // 5. Origin & Destination markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (origin && origin.source !== 'gps') {
      const pos: [number, number] = [origin.location.lat, origin.location.lng];
      if (!originMarkerRef.current) {
        originMarkerRef.current = L.marker(pos, {
          icon: createOriginIcon(),
          zIndexOffset: 800,
        }).addTo(map);
      } else {
        originMarkerRef.current.setLatLng(pos);
      }
    } else {
      originMarkerRef.current?.remove();
      originMarkerRef.current = null;
    }

    if (destination) {
      const pos: [number, number] = [
        destination.location.lat,
        destination.location.lng,
      ];
      if (!destMarkerRef.current) {
        destMarkerRef.current = L.marker(pos, {
          icon: createDestinationIcon(),
          zIndexOffset: 900,
        }).addTo(map);
      } else {
        destMarkerRef.current.setLatLng(pos);
      }
    } else {
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
    }
  }, [destination, origin]);

  // 6. Free OSRM route calculation & rendering
  const originKey = origin
    ? `${origin.location.lat.toFixed(6)},${origin.location.lng.toFixed(6)}`
    : '';
  const destKey = destination
    ? `${destination.location.lat.toFixed(6)},${destination.location.lng.toFixed(6)}`
    : '';

  useEffect(() => {
    const map = mapRef.current;
    if (!originKey || !destKey) {
      routePolylineRef.current?.remove();
      routePolylineRef.current = null;
      onLoadingRef.current(false);
      onErrorRef.current(null);
      onSummaryRef.current(null);
      return;
    }
    if (!map) return;

    const currentOrigin = originRef.current;
    const currentDest = destinationRef.current;
    if (!currentOrigin || !currentDest) return;

    const controller = new AbortController();
    onLoadingRef.current(true);
    onErrorRef.current(null);

    const profile = osrmProfile(travelMode);
    const coords = `${currentOrigin.location.lng},${currentOrigin.location.lat};${currentDest.location.lng},${currentDest.location.lat}`;
    const url = `https://router.project-osrm.org/route/v1/${profile}/${coords}?overview=full&geometries=geojson&steps=true`;

    fetch(url, {signal: controller.signal})
      .then((res) => {
        if (!res.ok) throw new Error(`Routing failed (${res.status})`);
        return res.json();
      })
      .then((data) => {
        const route = data?.routes?.[0];
        if (!route?.geometry?.coordinates?.length) {
          onSummaryRef.current(null);
          onErrorRef.current('No route found between these points.');
          return;
        }

        const path: LatLng[] = route.geometry.coordinates.map(
          (pair: [number, number]) => ({lat: pair[1], lng: pair[0]})
        );
        const latLngs = path.map((p) => [p.lat, p.lng] as [number, number]);

        routePolylineRef.current?.remove();
        routePolylineRef.current = L.polyline(latLngs, {
          color: '#0d6efd',
          weight: 6,
          opacity: 0.92,
        }).addTo(map);

        map.fitBounds(routePolylineRef.current.getBounds(), {
          paddingTopLeft: [window.innerWidth >= 640 ? 410 : 24, 48],
          paddingBottomRight: [48, 48],
        });

        const rawSteps = route.legs?.[0]?.steps ?? [];
        const steps: RouteStepInfo[] = rawSteps.map(
          (s: {
            distance?: number;
            duration?: number;
            name?: string;
            maneuver?: {type?: string; modifier?: string};
          }) => ({
            instructions: buildStepInstruction(s),
            distanceMeters: s.distance ?? 0,
            durationMillis: (s.duration ?? 0) * 1000,
            maneuver: s.maneuver?.type ?? null,
          })
        );

        onSummaryRef.current({
          distanceMeters: route.distance ?? 0,
          durationMillis: (route.duration ?? 0) * 1000,
          steps,
          path,
          originLabel: currentOrigin.label,
          destinationLabel: currentDest.label,
          travelMode,
        });
      })
      .catch((err: unknown) => {
        if ((err as Error)?.name === 'AbortError') return;
        routePolylineRef.current?.remove();
        routePolylineRef.current = null;
        onSummaryRef.current(null);
        onErrorRef.current('Unable to calculate free route right now.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          onLoadingRef.current(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [originKey, destKey, travelMode, routeVersion]);

  // 7. Live recorded breadcrumb track
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (recordedPoints.length < 2) {
      liveTrackRef.current?.remove();
      liveTrackRef.current = null;
      return;
    }

    const latLngs = recordedPoints.map(
      (pt) => [pt.lat, pt.lng] as [number, number]
    );
    if (!liveTrackRef.current) {
      liveTrackRef.current = L.polyline(latLngs, {
        color: '#dc2626',
        weight: 4,
        opacity: 0.9,
      }).addTo(map);
    } else {
      liveTrackRef.current.setLatLngs(latLngs);
    }
  }, [recordedPoints]);

  // 8. Viewed saved GPX track
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!viewedTrack || viewedTrack.points.length < 2) {
      viewedTrackRef.current?.remove();
      viewedTrackRef.current = null;
      return;
    }

    const latLngs = viewedTrack.points.map(
      (pt) => [pt.lat, pt.lng] as [number, number]
    );
    if (!viewedTrackRef.current) {
      viewedTrackRef.current = L.polyline(latLngs, {
        color: '#0f766e',
        weight: 4.5,
        opacity: 0.92,
      }).addTo(map);
    } else {
      viewedTrackRef.current.setLatLngs(latLngs);
    }

    map.fitBounds(viewedTrackRef.current.getBounds(), {
      paddingTopLeft: [window.innerWidth >= 640 ? 410 : 24, 48],
      paddingBottomRight: [48, 48],
    });
  }, [viewedTrack]);

  // 9. Saved waypoints with safe DOM-constructed popups
  useEffect(() => {
    const group = waypointMarkersRef.current;
    if (!group) return;
    group.clearLayers();

    waypoints.forEach((wp) => {
      const marker = L.marker([wp.lat, wp.lng], {
        icon: createWaypointIcon(selectedWaypointId === wp.id),
        zIndexOffset: 700,
      });

      marker.on('click', () => {
        onSelectWaypointRef.current(wp.id);
      });

      const container = document.createElement('div');
      container.style.cssText =
        'min-width:200px;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#0f172a;';

      const title = document.createElement('div');
      title.textContent = wp.name;
      title.style.cssText = 'font-size:13px;font-weight:600;margin-bottom:2px;';
      container.appendChild(title);

      const cat = document.createElement('div');
      cat.textContent = wp.category;
      cat.style.cssText = 'font-size:11px;color:#64748b;margin-bottom:4px;';
      container.appendChild(cat);

      if (wp.note) {
        const note = document.createElement('div');
        note.textContent = wp.note;
        note.style.cssText =
          'font-size:12px;color:#475569;margin-bottom:6px;line-height:1.4;';
        container.appendChild(note);
      }

      const coords = document.createElement('div');
      const coordText = formatCoordinatePair(wp.lat, wp.lng, coordFormat);
      coords.textContent = coordText;
      coords.style.cssText =
        'font-family:"JetBrains Mono",monospace;font-size:11px;color:#475569;margin-bottom:8px;';
      container.appendChild(coords);

      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;';
      row.appendChild(
        buildPopupButton(
          'Route',
          'flex:1;padding:5px 8px;font-size:11px;font-weight:600;color:#fff;background:#0d6efd;border:none;border-radius:6px;cursor:pointer;',
          () => {
            onNavigateToRef.current(wp.name, {lat: wp.lat, lng: wp.lng}, 'pin');
            marker.closePopup();
          }
        )
      );
      row.appendChild(
        buildPopupButton(
          'Fake GPS',
          'padding:5px 8px;font-size:11px;font-weight:600;color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;cursor:pointer;',
          () => {
            onMoveMockHereRef.current({lat: wp.lat, lng: wp.lng});
            marker.closePopup();
          }
        )
      );
      row.appendChild(
        buildPopupButton(
          'Copy',
          'padding:5px 8px;font-size:11px;font-weight:600;color:#334155;background:#f1f5f9;border:none;border-radius:6px;cursor:pointer;',
          () => onCopyCoordsRef.current(coordText)
        )
      );
      row.appendChild(
        buildPopupButton(
          'Delete',
          'padding:5px 8px;font-size:11px;font-weight:600;color:#dc2626;background:#fef2f2;border:none;border-radius:6px;cursor:pointer;',
          () => {
            onDeleteWaypointRef.current(wp.id);
            marker.closePopup();
          }
        )
      );
      container.appendChild(row);

      marker.bindPopup(container);
      marker.addTo(group);

      if (selectedWaypointId === wp.id) {
        marker.openPopup();
      }
    });
  }, [coordFormat, selectedWaypointId, waypoints]);

  // 10. Dropped map inspection pin popup
  const droppedLat = droppedPin?.lat ?? null;
  const droppedLng = droppedPin?.lng ?? null;

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (droppedPinMarkerRef.current) {
      removingPinInternallyRef.current = true;
      droppedPinMarkerRef.current.remove();
      droppedPinMarkerRef.current = null;
      removingPinInternallyRef.current = false;
    }

    if (droppedLat == null || droppedLng == null) return;
    const pinPoint: LatLng = {lat: droppedLat, lng: droppedLng};

    const marker = L.marker([droppedLat, droppedLng], {
      icon: createDroppedPinIcon(),
      zIndexOffset: 850,
    }).addTo(map);

    const container = document.createElement('div');
    container.style.cssText =
      'min-width:210px;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#0f172a;';

    const title = document.createElement('div');
    title.textContent = 'Selected Point';
    title.style.cssText = 'font-size:12px;font-weight:600;margin-bottom:4px;';
    container.appendChild(title);

    const coords = document.createElement('div');
    const coordText = formatCoordinatePair(
      droppedLat,
      droppedLng,
      coordFormat
    );
    coords.textContent = coordText;
    coords.style.cssText =
      'font-family:"JetBrains Mono",monospace;font-size:11px;color:#475569;margin-bottom:8px;';
    container.appendChild(coords);

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;';
    row.appendChild(
      buildPopupButton(
        'Route',
        'flex:1;padding:5px 8px;font-size:11px;font-weight:600;color:#fff;background:#0d6efd;border:none;border-radius:6px;cursor:pointer;',
        () => {
          onNavigateToRef.current(
            `${droppedLat.toFixed(4)}, ${droppedLng.toFixed(4)}`,
            pinPoint,
            'map'
          );
          onCloseDroppedPinRef.current();
        }
      )
    );
    row.appendChild(
      buildPopupButton(
        'Save Pin',
        'flex:1;padding:5px 8px;font-size:11px;font-weight:600;color:#0f172a;background:#f1f5f9;border:none;border-radius:6px;cursor:pointer;',
        () => onSaveDroppedPinRef.current(pinPoint)
      )
    );
    row.appendChild(
      buildPopupButton(
        'Copy',
        'padding:5px 8px;font-size:11px;font-weight:600;color:#334155;background:#f1f5f9;border:none;border-radius:6px;cursor:pointer;',
        () => onCopyCoordsRef.current(coordText)
      )
    );
    container.appendChild(row);

    container.appendChild(
      buildPopupButton(
        'Set Fake GPS Here',
        'width:100%;padding:6px 8px;font-size:11px;font-weight:600;color:#1d4ed8;background:#eff6ff;border:1px solid #bfdbfe;border-radius:6px;cursor:pointer;',
        () => {
          onMoveMockHereRef.current(pinPoint);
          onCloseDroppedPinRef.current();
        }
      )
    );

    marker.bindPopup(container).openPopup();
    marker.on('popupclose', () => {
      if (!removingPinInternallyRef.current) {
        onCloseDroppedPinRef.current();
      }
    });

    droppedPinMarkerRef.current = marker;
  }, [coordFormat, droppedLat, droppedLng]);

  const handleLocate = () => {
    const map = mapRef.current;
    if (!gpsReading) {
      onStartGps();
      return;
    }
    if (map) {
      map.setView([gpsReading.lat, gpsReading.lng], Math.max(map.getZoom(), 16), {
        animate: true,
      });
    }
    onToggleFollow();
  };

  return (
    <div className="relative w-full h-full">
      <div ref={containerRef} className="w-full h-full z-0" />

      {/* Floating bottom-right controls matching Google Map layout */}
      <div className="fixed bottom-6 right-4 z-20 flex flex-col items-end gap-2">
        {layersOpen && (
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg shadow-md">
            {LAYER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeLayer(opt.id);
                  setLayersOpen(false);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  mapLayer === opt.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col bg-white border border-slate-200 rounded-lg shadow-md overflow-hidden divide-y divide-slate-200">
          <button
            type="button"
            onClick={() => setLayersOpen((prev) => !prev)}
            aria-label="Switch map layer"
            title="Map layers"
            className={`w-10 h-10 flex items-center justify-center transition-colors ${
              layersOpen
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleLocate}
            aria-label="Center on GPS location"
            title={gpsReading ? 'Center on GPS' : 'Locate me'}
            className={`w-10 h-10 flex items-center justify-center transition-colors ${
              followGps && gpsReading
                ? 'bg-blue-600 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Crosshair className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Zoom in"
            title="Zoom in"
            className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Zoom out"
            title="Zoom out"
            className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
