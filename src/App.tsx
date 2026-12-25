/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useRef, useState} from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import {FreeMapView} from './components/FreeMapView';
import {GpsSidebar} from './components/GpsSidebar';
import {MapControls} from './components/MapControls';
import {MapMarkers} from './components/MapMarkers';
import {RouteLayer} from './components/RouteLayer';
import {WaypointModal} from './components/WaypointModal';
import {useGpsTracker} from './hooks/useGpsTracker';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {
  ActiveRouteSummary,
  CoordFormat,
  GpsReading,
  LatLng,
  MapLayerType,
  MapProvider,
  RouteEndpoint,
  RouteTravelMode,
  SavedTrack,
  SidebarTab,
  UnitSystem,
  Waypoint,
  WaypointCategory,
} from './types/gps';
import {
  loadStoredPrefs,
  loadStoredTracks,
  loadStoredWaypoints,
  saveStoredPrefs,
  saveStoredTracks,
  saveStoredWaypoints,
} from './utils/geo';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string) ?? '';
const DEFAULT_CENTER: LatLng = {lat: 20.0, lng: 0.0};
const DEFAULT_ZOOM = 3;

interface CameraControllerProps {
  gpsReading: GpsReading | null;
  followGps: boolean;
  focusTarget: LatLng | null;
  onFocusHandled: () => void;
  onUserDrag: () => void;
  mapCenterRef: React.MutableRefObject<LatLng | null>;
}

/** Smoothly pans the map to live GPS updates or explicit focus targets. */
function CameraController({
  gpsReading,
  followGps,
  focusTarget,
  onFocusHandled,
  onUserDrag,
  mapCenterRef,
}: CameraControllerProps) {
  const map = useMap();
  const hasCenteredInitialGpsRef = useRef(false);

  // Track latest map center so Mock GPS initializes right where the user is looking
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('idle', () => {
      const c = map.getCenter();
      if (c) {
        mapCenterRef.current = {lat: c.lat(), lng: c.lng()};
      }
    });
    return () => {
      listener.remove();
    };
  }, [map, mapCenterRef]);

  // Center on first real GPS fix automatically
  useEffect(() => {
    if (!map || !gpsReading) return;
    if (!hasCenteredInitialGpsRef.current) {
      hasCenteredInitialGpsRef.current = true;
      map.panTo({lat: gpsReading.lat, lng: gpsReading.lng});
      map.setZoom(15);
      return;
    }
    if (followGps) {
      map.panTo({lat: gpsReading.lat, lng: gpsReading.lng});
    }
  }, [map, gpsReading, followGps]);

  // Center on explicit waypoint/search target
  useEffect(() => {
    if (!map || !focusTarget) return;
    map.panTo(focusTarget);
    if ((map.getZoom() ?? 0) < 14) {
      map.setZoom(15);
    }
    onFocusHandled();
  }, [map, focusTarget, onFocusHandled]);

  // Turn off follow mode when user manually pans
  useEffect(() => {
    if (!map) return;
    const listener = map.addListener('dragstart', onUserDrag);
    return () => {
      listener.remove();
    };
  }, [map, onUserDrag]);

  return null;
}

export default function App() {
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<SidebarTab>('navigate');
  const [mapProvider, setMapProvider] = useState<MapProvider>(
    MAPS_API_KEY ? 'google' : 'free'
  );

  const initialPrefs = loadStoredPrefs();
  const [units, setUnits] = useState<UnitSystem>(initialPrefs.units);
  const [coordFormat, setCoordFormat] = useState<CoordFormat>(
    initialPrefs.coordFormat
  );
  const [mapLayer, setMapLayer] = useState<MapLayerType>('roadmap');
  const [followGps, setFollowGps] = useState(true);
  const [focusTarget, setFocusTarget] = useState<LatLng | null>(null);

  // Route planning state
  const [origin, setOrigin] = useState<RouteEndpoint | null>(null);
  const [destination, setDestination] = useState<RouteEndpoint | null>(null);
  const [travelMode, setTravelMode] = useState<RouteTravelMode>('DRIVING');
  const [routeVersion, setRouteVersion] = useState(0);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [routeSummary, setRouteSummary] = useState<ActiveRouteSummary | null>(
    null
  );

  // Map pin & waypoint state
  const [droppedPin, setDroppedPin] = useState<LatLng | null>(null);
  const [waypoints, setWaypoints] = useState<Waypoint[]>(() =>
    loadStoredWaypoints()
  );
  const [selectedWaypointId, setSelectedWaypointId] = useState<string | null>(
    null
  );
  const [pendingWaypointLoc, setPendingWaypointLoc] = useState<LatLng | null>(
    null
  );

  // Saved tracks state
  const [savedTracks, setSavedTracks] = useState<SavedTrack[]>(() =>
    loadStoredTracks()
  );
  const [viewedTrackId, setViewedTrackId] = useState<string | null>(null);
  const [mockPickMode, setMockPickMode] = useState(false);
  const mapCenterRef = useRef<LatLng | null>(null);

  // Non-intrusive toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const gps = useGpsTracker();
  const isOnline = useOnlineStatus();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Listen for Case A Google Maps Platform quota exhaustion event
  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  // Persist user preferences, waypoints, and tracks locally
  useEffect(() => {
    saveStoredPrefs({units, coordFormat});
  }, [units, coordFormat]);

  useEffect(() => {
    saveStoredWaypoints(waypoints);
  }, [waypoints]);

  useEffect(() => {
    saveStoredTracks(savedTracks);
  }, [savedTracks]);

  // Keep toast timer clean
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Auto-seed origin from first live GPS fix if no origin has been picked yet
  useEffect(() => {
    if (gps.reading && !origin && destination) {
      setOrigin({
        label: 'My GPS Location',
        location: {lat: gps.reading.lat, lng: gps.reading.lng},
        source: 'gps',
      });
    }
  }, [gps.reading, origin, destination]);

  const handleCopyCoords = useCallback(
    (text: string) => {
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard
          .writeText(text)
          .then(() => showToast('Coordinates copied'))
          .catch(() => showToast('Copy unavailable'));
      } else {
        showToast(text);
      }
    },
    [showToast]
  );

  const handleChangeMapProvider = useCallback(
    (nextProvider: MapProvider) => {
      if (nextProvider === mapProvider) return;
      // Clear provider-specific route data so Google content is never mixed on Free Map
      gps.stopRouteSimulation();
      setRouteSummary(null);
      setRouteError(null);
      setRouteLoading(false);
      if (origin?.source === 'search') setOrigin(null);
      if (destination?.source === 'search') setDestination(null);
      if (nextProvider === 'free' && travelMode === 'TRANSIT') {
        setTravelMode('DRIVING');
      }
      setMapProvider(nextProvider);
      showToast(
        nextProvider === 'free'
          ? 'Switched to Free Map (OpenStreetMap)'
          : 'Switched to Google Maps'
      );
    },
    [destination, gps, mapProvider, origin, showToast, travelMode]
  );

  const handlePointClick = useCallback(
    (point: LatLng) => {
      if (mockPickMode) {
        gps.setMockPosition(point);
        if (origin?.source === 'gps') {
          setOrigin({
            label: 'My GPS Location',
            location: point,
            source: 'gps',
          });
        }
        setMockPickMode(false);
        setFollowGps(true);
        showToast('Fake GPS location updated');
        return;
      }

      setSelectedWaypointId(null);
      setDroppedPin(point);
    },
    [gps, mockPickMode, origin?.source, showToast]
  );

  const handleMapClick = useCallback(
    (event: MapMouseEvent) => {
      const latLng = event.detail.latLng;
      if (!latLng) return;
      handlePointClick({lat: latLng.lat, lng: latLng.lng});
    },
    [handlePointClick]
  );

  const handleMoveMockHere = useCallback(
    (loc: LatLng) => {
      gps.setMockPosition(loc);
      if (origin?.source === 'gps') {
        setOrigin({
          label: 'My GPS Location',
          location: loc,
          source: 'gps',
        });
      }
      setFocusTarget(loc);
      setFollowGps(true);
      showToast('Fake GPS location set');
    },
    [gps, origin?.source, showToast]
  );

  const handleEnableMockMode = useCallback(() => {
    const initial =
      gps.reading
        ? {lat: gps.reading.lat, lng: gps.reading.lng}
        : droppedPin
          ? droppedPin
          : mapCenterRef.current ?? undefined;
    gps.enableMockMode(initial);
    if (initial) {
      setFocusTarget(initial);
    }
    setFollowGps(true);
    showToast('Fake GPS enabled');
  }, [droppedPin, gps, showToast]);

  const handleStartRouteSimulation = useCallback(() => {
    if (!routeSummary || routeSummary.path.length < 2) return;
    gps.startRouteSimulation(routeSummary.path);
    setFollowGps(true);
    showToast('Simulating route playback');
  }, [gps, routeSummary, showToast]);

  const handleUseGpsAsOrigin = useCallback(() => {
    if (gps.reading) {
      setOrigin({
        label: 'My GPS Location',
        location: {lat: gps.reading.lat, lng: gps.reading.lng},
        source: 'gps',
      });
      setFocusTarget({lat: gps.reading.lat, lng: gps.reading.lng});
      setFollowGps(true);
    } else {
      gps.startGps();
      showToast('Requesting live GPS location...');
    }
  }, [gps, showToast]);

  const handleNavigateTo = useCallback(
    (label: string, location: LatLng, source: 'pin' | 'map') => {
      setDestination({label, location, source});
      if (!origin && gps.reading) {
        setOrigin({
          label: 'My GPS Location',
          location: {lat: gps.reading.lat, lng: gps.reading.lng},
          source: 'gps',
        });
      }
      setActiveTab('navigate');
      setSidebarOpen(true);
      setFollowGps(false);
    },
    [gps.reading, origin]
  );

  const handleSwapEndpoints = useCallback(() => {
    setOrigin(destination);
    setDestination(origin);
  }, [destination, origin]);

  const handleClearRoute = useCallback(() => {
    setDestination(null);
    setRouteSummary(null);
    setRouteError(null);
    setRouteLoading(false);
  }, []);

  const handleSaveWaypoint = useCallback(
    (data: {
      name: string;
      note: string;
      category: WaypointCategory;
      lat: number;
      lng: number;
    }) => {
      const next: Waypoint = {
        id: `wp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: data.name,
        note: data.note,
        category: data.category,
        lat: data.lat,
        lng: data.lng,
        createdAt: Date.now(),
      };
      setWaypoints((prev) => [next, ...prev]);
      setPendingWaypointLoc(null);
      setDroppedPin(null);
      setSelectedWaypointId(next.id);
      setActiveTab('pins');
      showToast('Waypoint saved');
    },
    [showToast]
  );

  const handleDeleteWaypoint = useCallback(
    (id: string) => {
      setWaypoints((prev) => prev.filter((wp) => wp.id !== id));
      if (selectedWaypointId === id) {
        setSelectedWaypointId(null);
      }
      showToast('Waypoint deleted');
    },
    [selectedWaypointId, showToast]
  );

  const handleMarkCurrentSpot = useCallback(() => {
    if (gps.reading) {
      setPendingWaypointLoc({lat: gps.reading.lat, lng: gps.reading.lng});
      return;
    }
    if (droppedPin) {
      setPendingWaypointLoc(droppedPin);
      return;
    }
    gps.startGps();
    showToast('Enable GPS or click the map to place a pin');
  }, [droppedPin, gps, showToast]);

  const handleSaveRecording = useCallback(
    (name: string) => {
      const saved = gps.finalizeRecording(name);
      if (saved) {
        setSavedTracks((prev) => [saved, ...prev]);
        setViewedTrackId(saved.id);
        showToast('Track saved');
      } else {
        showToast('No GPS points recorded yet');
      }
    },
    [gps, showToast]
  );

  const handleDeleteTrack = useCallback(
    (id: string) => {
      setSavedTracks((prev) => prev.filter((t) => t.id !== id));
      if (viewedTrackId === id) {
        setViewedTrackId(null);
      }
      showToast('Track deleted');
    },
    [showToast, viewedTrackId]
  );

  const viewedTrack =
    savedTracks.find((t) => t.id === viewedTrackId) ?? null;

  return (
    <div className="relative flex flex-col w-screen h-screen overflow-hidden bg-slate-100">
      {/* Mandatory Case A Quota Exceeded Banner */}
      {quotaExceeded && mapProvider === 'google' && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm shrink-0">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account, or{' '}
            <button
              type="button"
              onClick={() => handleChangeMapProvider('free')}
              className="underline font-semibold text-amber-950 hover:text-amber-800 cursor-pointer"
            >
              switch to Free Map
            </button>
            .
          </span>
        </div>
      )}

      {/* Main Full-Viewport Map Container */}
      <div className="relative flex-1 w-full h-full min-h-0">
        {mapProvider === 'free' || !MAPS_API_KEY ? (
          <>
            <FreeMapView
              mapLayer={mapLayer}
              onChangeLayer={setMapLayer}
              gpsReading={gps.reading}
              followGps={followGps}
              onToggleFollow={() => setFollowGps((prev) => !prev)}
              onUserDrag={() => setFollowGps(false)}
              onStartGps={() => {
                setFollowGps(true);
                gps.startGps();
              }}
              focusTarget={focusTarget}
              onFocusHandled={() => setFocusTarget(null)}
              mapCenterRef={mapCenterRef}
              origin={origin}
              destination={destination}
              travelMode={travelMode}
              routeVersion={routeVersion}
              onRouteLoadingChange={setRouteLoading}
              onRouteError={setRouteError}
              onRouteSummary={setRouteSummary}
              recordedPoints={gps.recordedPoints}
              viewedTrack={viewedTrack}
              droppedPin={droppedPin}
              waypoints={waypoints}
              selectedWaypointId={selectedWaypointId}
              coordFormat={coordFormat}
              onMapClick={handlePointClick}
              onCloseDroppedPin={() => setDroppedPin(null)}
              onSelectWaypoint={(id) => {
                setDroppedPin(null);
                setSelectedWaypointId(id);
              }}
              onNavigateTo={handleNavigateTo}
              onSaveDroppedPin={(loc) => setPendingWaypointLoc(loc)}
              onMoveMockHere={handleMoveMockHere}
              onCopyCoords={handleCopyCoords}
              onDeleteWaypoint={handleDeleteWaypoint}
            />

            <GpsSidebar
              isOpen={sidebarOpen}
              onToggleOpen={() => setSidebarOpen((prev) => !prev)}
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              mapProvider={mapProvider}
              onChangeMapProvider={handleChangeMapProvider}
              units={units}
              coordFormat={coordFormat}
              onChangeUnits={setUnits}
              onChangeCoordFormat={setCoordFormat}
              gpsReading={gps.reading}
              gpsStatus={gps.status}
              gpsError={gps.errorMessage}
              onStartGps={() => {
                setFollowGps(true);
                gps.startGps();
              }}
              onStopGps={gps.stopGps}
              isMockMode={gps.isMockMode}
              mockConfig={gps.mockConfig}
              mockMoving={gps.mockMoving}
              mockSimulatingRoute={gps.mockSimulatingRoute}
              mockPickMode={mockPickMode}
              onEnableMockMode={handleEnableMockMode}
              onDisableMockMode={() => {
                setMockPickMode(false);
                gps.disableMockMode();
                showToast('Fake GPS turned off');
              }}
              onSetMockPosition={handleMoveMockHere}
              onUpdateMockMotion={gps.updateMockMotion}
              onToggleMockMovement={() => {
                setFollowGps(true);
                gps.toggleMockMovement();
              }}
              onToggleMockPickMode={() => {
                setMockPickMode((prev) => {
                  const next = !prev;
                  if (next)
                    showToast('Click anywhere on the map to set fake GPS');
                  return next;
                });
              }}
              onStartRouteSimulation={handleStartRouteSimulation}
              onStopRouteSimulation={() => {
                gps.stopRouteSimulation();
                showToast('Route simulation paused');
              }}
              recordingStatus={gps.recordingStatus}
              recordedPointCount={gps.recordedPoints.length}
              elapsedMs={gps.elapsedMs}
              trackDistanceMeters={gps.distanceMeters}
              maxSpeedMps={gps.maxSpeedMps}
              avgSpeedMps={gps.avgSpeedMps}
              onStartRecording={() => {
                setFollowGps(true);
                gps.startRecording();
              }}
              onPauseRecording={gps.pauseRecording}
              onResumeRecording={gps.resumeRecording}
              onDiscardRecording={gps.discardRecording}
              onSaveRecording={handleSaveRecording}
              savedTracks={savedTracks}
              viewedTrackId={viewedTrackId}
              onToggleViewTrack={(track) => {
                setViewedTrackId((curr) =>
                  curr === track.id ? null : track.id
                );
                setFollowGps(false);
              }}
              onDeleteTrack={handleDeleteTrack}
              origin={origin}
              destination={destination}
              travelMode={travelMode}
              routeLoading={routeLoading}
              routeError={routeError}
              routeSummary={routeSummary}
              onSetOrigin={(ep) => {
                setOrigin(ep);
                if (ep) {
                  setFollowGps(false);
                  if (!destination) {
                    setFocusTarget(ep.location);
                  }
                }
              }}
              onSetDestination={(ep) => {
                setDestination(ep);
                if (ep) {
                  setFollowGps(false);
                  if (!origin && gps.reading) {
                    setOrigin({
                      label: 'My GPS Location',
                      location: {lat: gps.reading.lat, lng: gps.reading.lng},
                      source: 'gps',
                    });
                  } else if (!origin) {
                    setFocusTarget(ep.location);
                  }
                }
              }}
              onSwapEndpoints={handleSwapEndpoints}
              onChangeTravelMode={setTravelMode}
              onRetryRoute={() => setRouteVersion((v) => v + 1)}
              onClearRoute={handleClearRoute}
              onUseGpsAsOrigin={handleUseGpsAsOrigin}
              waypoints={waypoints}
              onMarkCurrentSpot={handleMarkCurrentSpot}
              onFocusLocation={(loc) => {
                setFollowGps(false);
                setFocusTarget(loc);
              }}
              onNavigateTo={handleNavigateTo}
              onDeleteWaypoint={handleDeleteWaypoint}
              onCopyCoords={handleCopyCoords}
            />
          </>
        ) : (
          <APIProvider apiKey={MAPS_API_KEY}>
            <GoogleMap
              className="w-full h-full"
              mapId="DEMO_MAP_ID"
              defaultCenter={DEFAULT_CENTER}
              defaultZoom={DEFAULT_ZOOM}
              mapTypeId={mapLayer}
              gestureHandling="greedy"
              disableDefaultUI={true}
              clickableIcons={true}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onClick={handleMapClick}
            >
              <CameraController
                gpsReading={gps.reading}
                followGps={followGps}
                focusTarget={focusTarget}
                onFocusHandled={() => setFocusTarget(null)}
                onUserDrag={() => setFollowGps(false)}
                mapCenterRef={mapCenterRef}
              />

              <RouteLayer
                origin={origin}
                destination={destination}
                travelMode={travelMode}
                routeVersion={routeVersion}
                gpsReading={gps.reading}
                recordedPoints={gps.recordedPoints}
                viewedTrack={viewedTrack}
                onRouteLoadingChange={setRouteLoading}
                onRouteError={setRouteError}
                onRouteSummary={setRouteSummary}
              />

              <MapMarkers
                gpsReading={gps.reading}
                isMockMode={gps.isMockMode}
                origin={origin}
                destination={destination}
                droppedPin={droppedPin}
                waypoints={waypoints}
                selectedWaypointId={selectedWaypointId}
                coordFormat={coordFormat}
                onSelectWaypoint={(id) => {
                  setDroppedPin(null);
                  setSelectedWaypointId(id);
                }}
                onCloseDroppedPin={() => setDroppedPin(null)}
                onNavigateTo={handleNavigateTo}
                onSaveDroppedPin={(loc) => setPendingWaypointLoc(loc)}
                onMoveMockHere={handleMoveMockHere}
                onCopyCoords={handleCopyCoords}
                onDeleteWaypoint={handleDeleteWaypoint}
              />

              <MapControls
                mapLayer={mapLayer}
                onChangeLayer={setMapLayer}
                followGps={followGps}
                onToggleFollow={() => setFollowGps((prev) => !prev)}
                gpsReading={gps.reading}
                onStartGps={gps.startGps}
              />
            </GoogleMap>

            <GpsSidebar
              isOpen={sidebarOpen}
              onToggleOpen={() => setSidebarOpen((prev) => !prev)}
              activeTab={activeTab}
              onChangeTab={setActiveTab}
              mapProvider={mapProvider}
              onChangeMapProvider={handleChangeMapProvider}
              units={units}
              coordFormat={coordFormat}
              onChangeUnits={setUnits}
              onChangeCoordFormat={setCoordFormat}
              gpsReading={gps.reading}
              gpsStatus={gps.status}
              gpsError={gps.errorMessage}
              onStartGps={() => {
                setFollowGps(true);
                gps.startGps();
              }}
              onStopGps={gps.stopGps}
              isMockMode={gps.isMockMode}
              mockConfig={gps.mockConfig}
              mockMoving={gps.mockMoving}
              mockSimulatingRoute={gps.mockSimulatingRoute}
              mockPickMode={mockPickMode}
              onEnableMockMode={handleEnableMockMode}
              onDisableMockMode={() => {
                setMockPickMode(false);
                gps.disableMockMode();
                showToast('Fake GPS turned off');
              }}
              onSetMockPosition={handleMoveMockHere}
              onUpdateMockMotion={gps.updateMockMotion}
              onToggleMockMovement={() => {
                setFollowGps(true);
                gps.toggleMockMovement();
              }}
              onToggleMockPickMode={() => {
                setMockPickMode((prev) => {
                  const next = !prev;
                  if (next)
                    showToast('Click anywhere on the map to set fake GPS');
                  return next;
                });
              }}
              onStartRouteSimulation={handleStartRouteSimulation}
              onStopRouteSimulation={() => {
                gps.stopRouteSimulation();
                showToast('Route simulation paused');
              }}
              recordingStatus={gps.recordingStatus}
              recordedPointCount={gps.recordedPoints.length}
              elapsedMs={gps.elapsedMs}
              trackDistanceMeters={gps.distanceMeters}
              maxSpeedMps={gps.maxSpeedMps}
              avgSpeedMps={gps.avgSpeedMps}
              onStartRecording={() => {
                setFollowGps(true);
                gps.startRecording();
              }}
              onPauseRecording={gps.pauseRecording}
              onResumeRecording={gps.resumeRecording}
              onDiscardRecording={gps.discardRecording}
              onSaveRecording={handleSaveRecording}
              savedTracks={savedTracks}
              viewedTrackId={viewedTrackId}
              onToggleViewTrack={(track) => {
                setViewedTrackId((curr) =>
                  curr === track.id ? null : track.id
                );
                setFollowGps(false);
              }}
              onDeleteTrack={handleDeleteTrack}
              origin={origin}
              destination={destination}
              travelMode={travelMode}
              routeLoading={routeLoading}
              routeError={routeError}
              routeSummary={routeSummary}
              onSetOrigin={(ep) => {
                setOrigin(ep);
                if (ep) {
                  setFollowGps(false);
                  if (!destination) {
                    setFocusTarget(ep.location);
                  }
                }
              }}
              onSetDestination={(ep) => {
                setDestination(ep);
                if (ep) {
                  setFollowGps(false);
                  if (!origin && gps.reading) {
                    setOrigin({
                      label: 'My GPS Location',
                      location: {lat: gps.reading.lat, lng: gps.reading.lng},
                      source: 'gps',
                    });
                  } else if (!origin) {
                    setFocusTarget(ep.location);
                  }
                }
              }}
              onSwapEndpoints={handleSwapEndpoints}
              onChangeTravelMode={setTravelMode}
              onRetryRoute={() => setRouteVersion((v) => v + 1)}
              onClearRoute={handleClearRoute}
              onUseGpsAsOrigin={handleUseGpsAsOrigin}
              waypoints={waypoints}
              onMarkCurrentSpot={handleMarkCurrentSpot}
              onFocusLocation={(loc) => {
                setFollowGps(false);
                setFocusTarget(loc);
              }}
              onNavigateTo={handleNavigateTo}
              onDeleteWaypoint={handleDeleteWaypoint}
              onCopyCoords={handleCopyCoords}
            />
          </APIProvider>
        )}

        {/* Offline Connectivity Indicator */}
        {!isOnline && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-4 z-40 px-3 py-1.5 bg-amber-600 text-white text-xs font-medium rounded-lg shadow-lg pointer-events-none"
          >
            Offline — cached app shell active
          </div>
        )}

        {/* Compact Toast Feedback */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg shadow-lg pointer-events-none whitespace-nowrap"
          >
            {toastMessage}
          </div>
        )}

        {/* Save Waypoint Modal */}
        {pendingWaypointLoc && (
          <WaypointModal
            location={pendingWaypointLoc}
            coordFormat={coordFormat}
            onSave={handleSaveWaypoint}
            onClose={() => setPendingWaypointLoc(null)}
          />
        )}
      </div>
    </div>
  );
}
