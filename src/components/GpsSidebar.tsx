import {useEffect, useState} from 'react';
import {
  ArrowDownUp,
  ArrowUpRight,
  Bike,
  Bookmark,
  Bus,
  Car,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  Pause,
  Play,
  LocateFixed,
  Settings2,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveRouteSummary,
  CoordFormat,
  GpsReading,
  GpsStatus,
  LatLng,
  MapProvider,
  MockGpsConfig,
  RecordingStatus,
  RouteEndpoint,
  RouteTravelMode,
  SavedTrack,
  SidebarTab,
  UnitSystem,
  Waypoint,
  WaypointCategory,
} from '../types/gps';
import {
  buildTrackGpx,
  buildWaypointsGpx,
  downloadGpxFile,
  formatCardinal,
  formatCoordinatePair,
  formatDistance,
  formatDuration,
  formatElevation,
  formatEtaDuration,
  formatSingleCoord,
  formatSpeed,
} from '../utils/geo';
import {CompassDial} from './CompassDial';
import {FreePlaceSearchInput} from './FreePlaceSearchInput';
import {PlaceSearchInput} from './PlaceSearchInput';
import {PWAInstallButton} from './PWAInstallButton';

interface GpsSidebarProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  activeTab: SidebarTab;
  onChangeTab: (tab: SidebarTab) => void;
  mapProvider: MapProvider;
  onChangeMapProvider: (provider: MapProvider) => void;
  units: UnitSystem;
  coordFormat: CoordFormat;
  onChangeUnits: (units: UnitSystem) => void;
  onChangeCoordFormat: (format: CoordFormat) => void;
  // GPS live receiver
  gpsReading: GpsReading | null;
  gpsStatus: GpsStatus;
  gpsError: string | null;
  onStartGps: () => void;
  onStopGps: () => void;
  // Mock location simulation
  isMockMode: boolean;
  mockConfig: MockGpsConfig;
  mockMoving: boolean;
  mockSimulatingRoute: boolean;
  mockPickMode: boolean;
  onEnableMockMode: () => void;
  onDisableMockMode: () => void;
  onSetMockPosition: (coords: LatLng) => void;
  onUpdateMockMotion: (
    patch: Partial<Pick<MockGpsConfig, 'heading' | 'speedMps' | 'altitude' | 'accuracy'>>
  ) => void;
  onToggleMockMovement: () => void;
  onToggleMockPickMode: () => void;
  onStartRouteSimulation: () => void;
  onStopRouteSimulation: () => void;
  // Track recorder
  recordingStatus: RecordingStatus;
  recordedPointCount: number;
  elapsedMs: number;
  trackDistanceMeters: number;
  maxSpeedMps: number;
  avgSpeedMps: number;
  onStartRecording: () => void;
  onPauseRecording: () => void;
  onResumeRecording: () => void;
  onDiscardRecording: () => void;
  onSaveRecording: (name: string) => void;
  savedTracks: SavedTrack[];
  viewedTrackId: string | null;
  onToggleViewTrack: (track: SavedTrack) => void;
  onDeleteTrack: (id: string) => void;
  // Routing
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  travelMode: RouteTravelMode;
  routeLoading: boolean;
  routeError: string | null;
  routeSummary: ActiveRouteSummary | null;
  onSetOrigin: (ep: RouteEndpoint | null) => void;
  onSetDestination: (ep: RouteEndpoint | null) => void;
  onSwapEndpoints: () => void;
  onChangeTravelMode: (mode: RouteTravelMode) => void;
  onRetryRoute: () => void;
  onClearRoute: () => void;
  onUseGpsAsOrigin: () => void;
  // Waypoints
  waypoints: Waypoint[];
  onMarkCurrentSpot: () => void;
  onFocusLocation: (loc: LatLng) => void;
  onNavigateTo: (label: string, loc: LatLng, source: 'pin' | 'map') => void;
  onDeleteWaypoint: (id: string) => void;
  onCopyCoords: (text: string) => void;
}

const TRAVEL_MODES: {
  id: RouteTravelMode;
  label: string;
  icon: React.FC<{className?: string}>;
}[] = [
  {id: 'DRIVING', label: 'Drive', icon: Car},
  {id: 'WALKING', label: 'Walk', icon: Footprints},
  {id: 'BICYCLING', label: 'Bike', icon: Bike},
  {id: 'TRANSIT', label: 'Transit', icon: Bus},
];

const WAYPOINT_FILTERS: Array<'All' | WaypointCategory> = [
  'All',
  'Favorite',
  'Parking',
  'Trail',
  'Meeting',
];

function gpsStatusLabel(status: GpsStatus): string {
  switch (status) {
    case 'active':
      return 'Live GPS active';
    case 'requesting':
      return 'Acquiring signal...';
    case 'denied':
      return 'Permission denied';
    case 'error':
      return 'Signal unavailable';
    default:
      return 'Receiver idle';
  }
}

export function GpsSidebar({
  isOpen,
  onToggleOpen,
  activeTab,
  onChangeTab,
  mapProvider,
  onChangeMapProvider,
  units,
  coordFormat,
  onChangeUnits,
  onChangeCoordFormat,
  gpsReading,
  gpsStatus,
  gpsError,
  onStartGps,
  onStopGps,
  isMockMode,
  mockConfig,
  mockMoving,
  mockSimulatingRoute,
  mockPickMode,
  onEnableMockMode,
  onDisableMockMode,
  onSetMockPosition,
  onUpdateMockMotion,
  onToggleMockMovement,
  onToggleMockPickMode,
  onStartRouteSimulation,
  onStopRouteSimulation,
  recordingStatus,
  recordedPointCount,
  elapsedMs,
  trackDistanceMeters,
  maxSpeedMps,
  avgSpeedMps,
  onStartRecording,
  onPauseRecording,
  onResumeRecording,
  onDiscardRecording,
  onSaveRecording,
  savedTracks,
  viewedTrackId,
  onToggleViewTrack,
  onDeleteTrack,
  origin,
  destination,
  travelMode,
  routeLoading,
  routeError,
  routeSummary,
  onSetOrigin,
  onSetDestination,
  onSwapEndpoints,
  onChangeTravelMode,
  onRetryRoute,
  onClearRoute,
  onUseGpsAsOrigin,
  waypoints,
  onMarkCurrentSpot,
  onFocusLocation,
  onNavigateTo,
  onDeleteWaypoint,
  onCopyCoords,
}: GpsSidebarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [waypointFilter, setWaypointFilter] = useState<
    'All' | WaypointCategory
  >('All');
  const [savingTrackMode, setSavingTrackMode] = useState(false);
  const [trackNameDraft, setTrackNameDraft] = useState('');
  const [mockLatInput, setMockLatInput] = useState(mockConfig.lat.toFixed(6));
  const [mockLngInput, setMockLngInput] = useState(mockConfig.lng.toFixed(6));
  const [mockCoordError, setMockCoordError] = useState<string | null>(null);
  const [mockPlaceLabel, setMockPlaceLabel] = useState('');

  useEffect(() => {
    setMockLatInput(mockConfig.lat.toFixed(6));
    setMockLngInput(mockConfig.lng.toFixed(6));
  }, [mockConfig.lat, mockConfig.lng]);

  const handleApplyMockCoords = () => {
    const parsedLat = Number(mockLatInput.trim());
    const parsedLng = Number(mockLngInput.trim());
    if (
      !Number.isFinite(parsedLat) ||
      !Number.isFinite(parsedLng) ||
      parsedLat < -85 ||
      parsedLat > 85 ||
      parsedLng < -180 ||
      parsedLng > 180
    ) {
      setMockCoordError('Enter valid lat (-85 to 85) and lng (-180 to 180).');
      return;
    }
    setMockCoordError(null);
    onSetMockPosition({lat: parsedLat, lng: parsedLng});
  };

  const speedDisplayFactor = units === 'imperial' ? 2.236936 : 3.6;
  const maxSliderSpeed = units === 'imperial' ? 85 : 140;
  const currentMockSpeedDisplay = Math.round(
    mockConfig.speedMps * speedDisplayFactor
  );

  const filteredWaypoints =
    waypointFilter === 'All'
      ? waypoints
      : waypoints.filter((w) => w.category === waypointFilter);

  const liveSpeed = formatSpeed(gpsReading?.speed ?? null, units);
  const avgSpeed = formatSpeed(avgSpeedMps, units);
  const maxSpeed = formatSpeed(maxSpeedMps, units);

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open CompassKit navigation panel"
        className="fixed top-4 left-4 z-30 inline-flex items-center gap-2 h-11 px-4 bg-white border border-slate-200 rounded-xl shadow-lg text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors whitespace-nowrap"
      >
        <Navigation className="w-4 h-4 text-blue-600" />
        <span>CompassKit</span>
        <ChevronRight className="w-4 h-4 text-slate-400" />
      </button>
    );
  }

  const handleOpenSaveTrack = () => {
    onPauseRecording();
    const dateStr = new Date().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
    const timeStr = new Date().toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
    });
    setTrackNameDraft(`Track ${dateStr} ${timeStr}`);
    setSavingTrackMode(true);
  };

  const handleConfirmSaveTrack = () => {
    onSaveRecording(trackNameDraft.trim() || 'Recorded Track');
    setSavingTrackMode(false);
    setTrackNameDraft('');
  };

  return (
    <aside
      className="fixed top-3 left-3 right-3 sm:right-auto sm:top-4 sm:left-4 sm:bottom-4 max-h-[58vh] sm:max-h-none sm:w-[376px] z-30 flex flex-col bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden"
      aria-label="CompassKit GPS controls"
    >
      {/* Top Panel Header */}
      <div className="flex items-center justify-between gap-2 px-3 sm:px-4 h-14 border-b border-slate-200 shrink-0">
        <span className="text-[15px] sm:text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          CompassKit
        </span>

        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <div
            className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-lg"
            role="group"
            aria-label="Map provider"
          >
            <button
              type="button"
              onClick={() => onChangeMapProvider('google')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                mapProvider === 'google'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Google
            </button>
            <button
              type="button"
              onClick={() => onChangeMapProvider('free')}
              className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                mapProvider === 'free'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Free Map
            </button>
          </div>
          <button
            type="button"
            onClick={() => setSettingsOpen((prev) => !prev)}
            aria-label="Units and coordinate format settings"
            aria-expanded={settingsOpen}
            className={`w-8 h-8 flex items-center justify-center rounded-lg transition-colors ${
              settingsOpen
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-label="Collapse panel"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Inline Preferences Drawer */}
      {settingsOpen && (
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-600">Units</span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeUnits('metric')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  units === 'metric'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Metric (km)
              </button>
              <button
                type="button"
                onClick={() => onChangeUnits('imperial')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  units === 'imperial'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Imperial (mi)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-slate-600">
              Coordinates
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => onChangeCoordFormat('dd')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  coordFormat === 'dd'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Decimal
              </button>
              <button
                type="button"
                onClick={() => onChangeCoordFormat('dms')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  coordFormat === 'dms'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                DMS
              </button>
            </div>
          </div>

          <PWAInstallButton />
        </div>
      )}

      {/* Primary Section Tabs */}
      <div className="px-4 py-2.5 border-b border-slate-200 shrink-0">
        <div
          className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg"
          role="tablist"
          aria-label="GPS workspace sections"
        >
          {(
            [
              {id: 'navigate', label: 'Navigate'},
              {id: 'track', label: 'Track'},
              {id: 'pins', label: 'Pins'},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => onChangeTab(tab.id)}
              className={`h-8 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
              {tab.id === 'pins' && waypoints.length > 0 && (
                <span className="ml-1 font-mono text-[11px] text-slate-400">
                  {waypoints.length}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Active Tab Body */}
      <div className="flex-1 overflow-y-auto gps-panel-scroll">
        {/* ================= NAVIGATE TAB ================= */}
        {activeTab === 'navigate' && (
          <div className="p-4 space-y-4">
            <div className="space-y-3">
              {mapProvider === 'free' ? (
                <FreePlaceSearchInput
                  id="gps-origin-input"
                  label="From"
                  placeholder="Search starting point..."
                  valueLabel={origin?.label ?? ''}
                  dotColor="blue"
                  onSelect={(ep) => onSetOrigin(ep)}
                  onClear={() => onSetOrigin(null)}
                  rightAction={
                    <button
                      type="button"
                      onClick={onUseGpsAsOrigin}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>Use GPS</span>
                    </button>
                  }
                />
              ) : (
                <PlaceSearchInput
                  id="gps-origin-input"
                  label="From"
                  placeholder="Search starting point..."
                  valueLabel={origin?.label ?? ''}
                  dotColor="blue"
                  originBias={gpsReading}
                  onSelect={(ep) => onSetOrigin(ep)}
                  onClear={() => onSetOrigin(null)}
                  rightAction={
                    <button
                      type="button"
                      onClick={onUseGpsAsOrigin}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap"
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>Use GPS</span>
                    </button>
                  }
                />
              )}

              <div className="flex items-center justify-end -my-1.5">
                <button
                  type="button"
                  onClick={onSwapEndpoints}
                  disabled={!origin && !destination}
                  aria-label="Swap starting point and destination"
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-900 disabled:opacity-40 transition-colors"
                >
                  <ArrowDownUp className="w-3.5 h-3.5" />
                  <span>Swap</span>
                </button>
              </div>

              {mapProvider === 'free' ? (
                <FreePlaceSearchInput
                  id="gps-destination-input"
                  label="To"
                  placeholder="Search destination or click map..."
                  valueLabel={destination?.label ?? ''}
                  dotColor="red"
                  onSelect={(ep) => onSetDestination(ep)}
                  onClear={() => onSetDestination(null)}
                />
              ) : (
                <PlaceSearchInput
                  id="gps-destination-input"
                  label="To"
                  placeholder="Search destination or click map..."
                  valueLabel={destination?.label ?? ''}
                  dotColor="red"
                  originBias={origin?.location ?? gpsReading}
                  onSelect={(ep) => onSetDestination(ep)}
                  onClear={() => onSetDestination(null)}
                />
              )}
            </div>

            {/* Travel Mode Switcher */}
            <div
              className={`grid gap-1 p-1 bg-slate-100 rounded-lg ${
                mapProvider === 'free' ? 'grid-cols-3' : 'grid-cols-4'
              }`}
            >
              {(mapProvider === 'free'
                ? TRAVEL_MODES.filter((m) => m.id !== 'TRANSIT')
                : TRAVEL_MODES
              ).map((mode) => {
                const Icon = mode.icon;
                const active = travelMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChangeTravelMode(mode.id)}
                    className={`flex items-center justify-center gap-1 h-8 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{mode.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Loading State */}
            {routeLoading && (
              <div className="flex items-center gap-2.5 py-4 border-t border-slate-200 text-sm text-slate-600">
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                <span>Calculating route...</span>
              </div>
            )}

            {/* Error State */}
            {routeError && !routeLoading && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800 space-y-2"
              >
                <p>{routeError}</p>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onRetryRoute}
                    className="font-semibold underline hover:text-red-950"
                  >
                    Try again
                  </button>
                  <button
                    type="button"
                    onClick={onClearRoute}
                    className="font-medium text-red-700 hover:text-red-900"
                  >
                    Clear route
                  </button>
                </div>
              </div>
            )}

            {/* Route Summary & Turn-by-Turn Instructions */}
            {routeSummary && !routeLoading && (
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
                      {formatEtaDuration(routeSummary.durationMillis)}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                      <span>
                        {formatDistance(routeSummary.distanceMeters, units)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {TRAVEL_MODES.find(
                          (m) => m.id === routeSummary.travelMode
                        )?.label ?? 'Drive'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearRoute}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Clear</span>
                  </button>
                </div>

                {routeSummary.path.length >= 2 && (
                  <div className="flex items-center gap-2">
                    {mockSimulatingRoute ? (
                      <button
                        type="button"
                        onClick={onStopRouteSimulation}
                        className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Square className="w-3.5 h-3.5" />
                        <span>Stop Route Mock</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onStartRouteSimulation}
                        className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>Simulate Route (Fake GPS)</span>
                      </button>
                    )}
                  </div>
                )}

                {routeSummary.steps.length > 0 && (
                  <div className="border-t border-slate-200">
                    <div className="py-2.5 text-xs font-semibold text-slate-700">
                      Turn-by-turn directions
                    </div>
                    <ol className="divide-y divide-slate-100">
                      {routeSummary.steps.map((step, idx) => (
                        <li
                          key={`${idx}-${step.distanceMeters}`}
                          className="py-2.5 flex items-start gap-3"
                        >
                          <span className="font-mono text-[11px] tabular-nums text-slate-400 w-5 shrink-0 pt-0.5 text-right">
                            {idx + 1}.
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-slate-800 leading-snug">
                              {step.instructions}
                            </p>
                            {step.distanceMeters > 0 && (
                              <span className="block font-mono text-xs tabular-nums text-slate-500 mt-0.5">
                                {formatDistance(step.distanceMeters, units)}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>
            )}

            {/* Empty State Guidance */}
            {!routeSummary && !routeLoading && !routeError && (
              <div className="pt-4 border-t border-slate-200 space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  Plan a route anywhere
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Search a starting point and destination above, enable live
                  GPS, or click directly on the map to inspect coordinates and
                  route there.
                </p>
                {gpsStatus !== 'active' && (
                  <button
                    type="button"
                    onClick={onStartGps}
                    className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    <span>Enable Live GPS</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* ================= TRACK TAB ================= */}
        {activeTab === 'track' && (
          <div className="divide-y divide-slate-200">
            {/* Live Receiver Readout */}
            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    GPS Receiver
                  </div>
                  <div
                    className={`text-xs ${
                      isMockMode ? 'text-blue-600 font-medium' : 'text-slate-500'
                    }`}
                  >
                    {isMockMode
                      ? mockSimulatingRoute
                        ? 'Fake GPS following route'
                        : mockMoving
                          ? 'Fake GPS moving'
                          : 'Fake GPS active'
                      : gpsStatusLabel(gpsStatus)}
                  </div>
                </div>
                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (isMockMode) onDisableMockMode();
                      onStartGps();
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      !isMockMode
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Real
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isMockMode) {
                        onEnableMockMode();
                        setMockLatInput(mockConfig.lat.toFixed(6));
                        setMockLngInput(mockConfig.lng.toFixed(6));
                      }
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      isMockMode
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Fake GPS
                  </button>
                </div>
              </div>

              {!isMockMode && (
                <div className="flex items-center justify-between gap-2">
                  {gpsStatus === 'active' || gpsStatus === 'requesting' ? (
                    <button
                      type="button"
                      onClick={onStopGps}
                      className="w-full h-9 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Stop Real GPS
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onStartGps}
                      className="w-full h-9 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Start Real GPS
                    </button>
                  )}
                </div>
              )}

              {gpsError && !isMockMode && (
                <div
                  role="alert"
                  className="p-2.5 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg leading-relaxed"
                >
                  {gpsError}
                </div>
              )}

              {/* Coordinates */}
              <div className="flex items-center justify-between gap-2 py-2.5 px-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="min-w-0 font-mono text-xs tabular-nums text-slate-800 space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 w-7">Lat</span>
                    <span className="truncate">
                      {gpsReading
                        ? formatSingleCoord(gpsReading.lat, 'lat', coordFormat)
                        : '--'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400 w-7">Lng</span>
                    <span className="truncate">
                      {gpsReading
                        ? formatSingleCoord(gpsReading.lng, 'lng', coordFormat)
                        : '--'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!gpsReading}
                  onClick={() => {
                    if (!gpsReading) return;
                    onCopyCoords(
                      formatCoordinatePair(
                        gpsReading.lat,
                        gpsReading.lng,
                        coordFormat
                      )
                    );
                  }}
                  aria-label="Copy current GPS coordinates"
                  className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-40 rounded-lg transition-colors shrink-0"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>

              {/* Telemetry Grid + Compass */}
              <div className="flex items-center gap-4">
                <div className="grid grid-cols-2 gap-x-4 gap-y-3 flex-1">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Speed
                    </div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 leading-tight">
                      {gpsReading ? liveSpeed.value : '--'}
                      <span className="text-xs font-normal text-slate-500 ml-1">
                        {liveSpeed.unit}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Heading
                    </div>
                    <div className="font-mono text-lg font-semibold tabular-nums text-slate-900 leading-tight">
                      {gpsReading?.heading != null &&
                      Number.isFinite(gpsReading.heading)
                        ? `${Math.round(gpsReading.heading)}°`
                        : '--'}
                      <span className="text-xs font-normal text-slate-500 ml-1">
                        {formatCardinal(gpsReading?.heading ?? null)}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Altitude
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {formatElevation(gpsReading?.altitude ?? null, units)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] font-medium text-slate-500">
                      Accuracy
                    </div>
                    <div className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                      {gpsReading
                        ? `±${formatDistance(gpsReading.accuracy, units)}`
                        : '--'}
                    </div>
                  </div>
                </div>
                <CompassDial heading={gpsReading?.heading ?? null} size={64} />
              </div>
            </div>

            {/* Mock Location Simulator Controls */}
            {isMockMode && (
              <div className="p-4 space-y-3 bg-white">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900">
                    Fake GPS Controls
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMockPlaceLabel('');
                      onDisableMockMode();
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 underline"
                  >
                    Turn off
                  </button>
                </div>

                <p className="text-[11px] leading-relaxed text-slate-500">
                  Changes location inside CompassKit only. Browsers cannot change
                  your device&apos;s real GPS location for other apps.
                </p>

                {/* Search any place on the active map provider to set fake GPS */}
                {mapProvider === 'free' ? (
                  <FreePlaceSearchInput
                    id="mock-place-search"
                    label="Search place"
                    placeholder="Jump fake GPS to any place..."
                    valueLabel={mockPlaceLabel}
                    dotColor="blue"
                    onSelect={(ep) => {
                      setMockPlaceLabel(ep.label);
                      onSetMockPosition(ep.location);
                    }}
                    onClear={() => setMockPlaceLabel('')}
                  />
                ) : (
                  <PlaceSearchInput
                    id="mock-place-search"
                    label="Search place"
                    placeholder="Jump fake GPS to any place..."
                    valueLabel={mockPlaceLabel}
                    dotColor="blue"
                    originBias={gpsReading}
                    onSelect={(ep) => {
                      setMockPlaceLabel(ep.label);
                      onSetMockPosition(ep.location);
                    }}
                    onClear={() => setMockPlaceLabel('')}
                  />
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="mock-lat"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Latitude
                    </label>
                    <input
                      id="mock-lat"
                      type="text"
                      inputMode="decimal"
                      value={mockLatInput}
                      onChange={(e) => {
                        setMockLatInput(e.target.value);
                        setMockCoordError(null);
                      }}
                      className="w-full h-9 px-2.5 font-mono text-xs tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="mock-lng"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Longitude
                    </label>
                    <input
                      id="mock-lng"
                      type="text"
                      inputMode="decimal"
                      value={mockLngInput}
                      onChange={(e) => {
                        setMockLngInput(e.target.value);
                        setMockCoordError(null);
                      }}
                      className="w-full h-9 px-2.5 font-mono text-xs tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                    />
                  </div>
                </div>

                {mockCoordError && (
                  <p className="text-xs text-red-600" role="alert">
                    {mockCoordError}
                  </p>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApplyMockCoords}
                    className="flex-1 h-9 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Set Coordinates
                  </button>
                  <button
                    type="button"
                    onClick={onToggleMockPickMode}
                    className={`flex-1 h-9 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap border ${
                      mockPickMode
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {mockPickMode ? 'Tap Map Active' : 'Pick on Map'}
                  </button>
                </div>

                {/* Speed & Heading Controls */}
                <div className="space-y-2.5 pt-1">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-600">Speed</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {currentMockSpeedDisplay}{' '}
                        {units === 'imperial' ? 'mph' : 'km/h'}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={maxSliderSpeed}
                      step={1}
                      value={Math.min(currentMockSpeedDisplay, maxSliderSpeed)}
                      onChange={(e) => {
                        const displayVal = Number(e.target.value);
                        onUpdateMockMotion({
                          speedMps: displayVal / speedDisplayFactor,
                        });
                      }}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-slate-600">
                        Heading
                      </span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {Math.round(mockConfig.heading)}°{' '}
                        {formatCardinal(mockConfig.heading)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={359}
                      step={1}
                      value={Math.round(mockConfig.heading)}
                      onChange={(e) =>
                        onUpdateMockMotion({heading: Number(e.target.value)})
                      }
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMockMotion({heading: mockConfig.heading - 15})
                    }
                    className="h-9 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    −15°
                  </button>
                  <button
                    type="button"
                    onClick={
                      mockSimulatingRoute
                        ? onStopRouteSimulation
                        : onToggleMockMovement
                    }
                    className={`flex-1 h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                      mockMoving
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {mockMoving ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause Movement</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Moving</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateMockMotion({heading: mockConfig.heading + 15})
                    }
                    className="h-9 px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                  >
                    +15°
                  </button>
                </div>

                {routeSummary && routeSummary.path.length >= 2 && (
                  <button
                    type="button"
                    onClick={
                      mockSimulatingRoute
                        ? onStopRouteSimulation
                        : onStartRouteSimulation
                    }
                    className="w-full h-9 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {mockSimulatingRoute
                      ? 'Stop Route Playback'
                      : 'Drive Active Route'}
                  </button>
                )}
              </div>
            )}

            {/* Track Recorder */}
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-900">
                  Track Recorder
                </span>
                {recordingStatus !== 'idle' && (
                  <span
                    className={`text-xs font-semibold ${
                      recordingStatus === 'recording'
                        ? 'text-red-600'
                        : 'text-amber-700'
                    }`}
                  >
                    {recordingStatus === 'recording' ? 'Recording' : 'Paused'}
                  </span>
                )}
              </div>

              {recordingStatus !== 'idle' && (
                <div className="grid grid-cols-3 gap-3 py-2">
                  <div>
                    <div className="text-[11px] text-slate-500">Time</div>
                    <div className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {formatDuration(elapsedMs)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Distance</div>
                    <div className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {formatDistance(trackDistanceMeters, units)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Points</div>
                    <div className="font-mono text-base font-semibold tabular-nums text-slate-900">
                      {recordedPointCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Avg speed</div>
                    <div className="font-mono text-xs font-medium tabular-nums text-slate-700">
                      {avgSpeed.value} {avgSpeed.unit}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Max speed</div>
                    <div className="font-mono text-xs font-medium tabular-nums text-slate-700">
                      {maxSpeed.value} {maxSpeed.unit}
                    </div>
                  </div>
                </div>
              )}

              {savingTrackMode ? (
                <div className="space-y-2.5 pt-1">
                  <label
                    htmlFor="track-save-name"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Track name
                  </label>
                  <input
                    id="track-save-name"
                    type="text"
                    value={trackNameDraft}
                    onChange={(e) => setTrackNameDraft(e.target.value)}
                    className="w-full h-9 px-3 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmSaveTrack}
                      className="flex-1 h-9 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors"
                    >
                      Save Track
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSavingTrackMode(false);
                        onDiscardRecording();
                      }}
                      className="h-9 px-3 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                    >
                      Discard
                    </button>
                    <button
                      type="button"
                      onClick={() => setSavingTrackMode(false)}
                      className="h-9 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : recordingStatus === 'idle' ? (
                <button
                  type="button"
                  onClick={onStartRecording}
                  className="w-full h-10 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>Start Recording</span>
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  {recordingStatus === 'recording' ? (
                    <button
                      type="button"
                      onClick={onPauseRecording}
                      className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      <span>Pause</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onResumeRecording}
                      className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Resume</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleOpenSaveTrack}
                    className="flex-1 h-9 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>Finish & Save</span>
                  </button>
                </div>
              )}
            </div>

            {/* Saved Tracks List */}
            <div className="p-4 space-y-2">
              <div className="text-sm font-semibold text-slate-900">
                Saved Tracks
              </div>
              {savedTracks.length === 0 ? (
                <p className="text-xs text-slate-500 leading-relaxed py-2">
                  No recorded tracks yet. Start recording while moving to log
                  your route and export GPX files.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {savedTracks.map((trk) => {
                    const isViewing = viewedTrackId === trk.id;
                    return (
                      <li key={trk.id} className="py-3 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-slate-900 truncate">
                              {trk.name}
                            </div>
                            <div className="text-xs text-slate-500 tabular-nums">
                              {new Date(trk.createdAt).toLocaleDateString()} ·{' '}
                              {formatDistance(trk.distanceMeters, units)} ·{' '}
                              {formatDuration(trk.durationMs)}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => onToggleViewTrack(trk)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                              isViewing
                                ? 'bg-teal-700 text-white'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                            }`}
                          >
                            <ArrowUpRight className="w-3 h-3" />
                            <span>{isViewing ? 'Showing' : 'Show on map'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadGpxFile(trk.name, buildTrackGpx(trk))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>GPX</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTrack(trk.id)}
                            aria-label={`Delete track ${trk.name}`}
                            className="ml-auto p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        {/* ================= PINS TAB ================= */}
        {activeTab === 'pins' && (
          <div className="p-4 space-y-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onMarkCurrentSpot}
                className="flex-1 h-10 inline-flex items-center justify-center gap-2 px-3 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>Mark My Spot</span>
              </button>
              {waypoints.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    downloadGpxFile(
                      'compasskit-waypoints',
                      buildWaypointsGpx(waypoints)
                    )
                  }
                  className="h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export GPX</span>
                </button>
              )}
            </div>

            {/* Category Filters */}
            {waypoints.length > 0 && (
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {WAYPOINT_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setWaypointFilter(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      waypointFilter === cat
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}

            {filteredWaypoints.length === 0 ? (
              <div className="py-6 border-t border-slate-200 space-y-1.5">
                <p className="text-sm font-medium text-slate-800">
                  No saved pins yet
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Click anywhere on the map to drop a pin and save it, or press
                  Mark My Spot using your live GPS location.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 border-t border-slate-200">
                {filteredWaypoints.map((wp) => (
                  <li key={wp.id} className="py-3 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onFocusLocation({lat: wp.lat, lng: wp.lng})
                        }
                        className="text-left min-w-0 flex-1 group"
                      >
                        <div className="text-sm font-medium text-slate-900 group-hover:text-blue-600 truncate transition-colors">
                          {wp.name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 tabular-nums font-mono">
                          <span className="font-sans">{wp.category}</span> ·{' '}
                          {formatCoordinatePair(wp.lat, wp.lng, coordFormat)}
                        </div>
                        {wp.note && (
                          <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                            {wp.note}
                          </p>
                        )}
                      </button>
                    </div>
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateTo(wp.name, {lat: wp.lat, lng: wp.lng}, 'pin')
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Navigation className="w-3 h-3" />
                        <span>Route</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onFocusLocation({lat: wp.lat, lng: wp.lng})
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                      >
                        <MapPin className="w-3 h-3" />
                        <span>Locate</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onCopyCoords(
                            formatCoordinatePair(wp.lat, wp.lng, coordFormat)
                          )
                        }
                        aria-label={`Copy coordinates for ${wp.name}`}
                        className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteWaypoint(wp.id)}
                        aria-label={`Delete waypoint ${wp.name}`}
                        className="ml-auto p-1.5 text-slate-400 hover:text-red-600 rounded transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
