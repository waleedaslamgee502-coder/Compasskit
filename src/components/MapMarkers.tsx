import {AdvancedMarker, InfoWindow} from '@vis.gl/react-google-maps';
import {Bookmark, Copy, Flag, LocateFixed, Navigation, Trash2} from 'lucide-react';
import {
  CoordFormat,
  GpsReading,
  LatLng,
  RouteEndpoint,
  Waypoint,
} from '../types/gps';
import {formatCoordinatePair} from '../utils/geo';

interface MapMarkersProps {
  gpsReading: GpsReading | null;
  isMockMode: boolean;
  origin: RouteEndpoint | null;
  destination: RouteEndpoint | null;
  droppedPin: LatLng | null;
  waypoints: Waypoint[];
  selectedWaypointId: string | null;
  coordFormat: CoordFormat;
  onSelectWaypoint: (id: string | null) => void;
  onCloseDroppedPin: () => void;
  onNavigateTo: (label: string, loc: LatLng, source: 'pin' | 'map') => void;
  onSaveDroppedPin: (loc: LatLng) => void;
  onMoveMockHere: (loc: LatLng) => void;
  onCopyCoords: (text: string) => void;
  onDeleteWaypoint: (id: string) => void;
}

/**
 * Renders all modern AdvancedMarker pins (live or mock GPS puck with heading
 * cone, route endpoints, dropped map pin, and user waypoints) plus InfoWindows.
 */
export function MapMarkers({
  gpsReading,
  isMockMode,
  origin,
  destination,
  droppedPin,
  waypoints,
  selectedWaypointId,
  coordFormat,
  onSelectWaypoint,
  onCloseDroppedPin,
  onNavigateTo,
  onSaveDroppedPin,
  onMoveMockHere,
  onCopyCoords,
  onDeleteWaypoint,
}: MapMarkersProps) {
  const selectedWaypoint =
    waypoints.find((w) => w.id === selectedWaypointId) ?? null;

  return (
    <>
      {/* Live or Mock GPS position puck */}
      {gpsReading && (
        <AdvancedMarker
          position={{lat: gpsReading.lat, lng: gpsReading.lng}}
          title={
            isMockMode ? 'Mock GPS position' : 'Your live GPS position'
          }
          zIndex={100}
        >
          <div className="relative flex items-center justify-center w-10 h-10 pointer-events-none">
            {gpsReading.heading != null &&
              Number.isFinite(gpsReading.heading) && (
                <div
                  className="absolute inset-0 flex items-start justify-center"
                  style={{transform: `rotate(${gpsReading.heading}deg)`}}
                >
                  <div
                    className="w-0 h-0 -mt-1.5"
                    style={{
                      borderLeft: '7px solid transparent',
                      borderRight: '7px solid transparent',
                      borderBottom: '12px solid rgba(13, 110, 253, 0.72)',
                    }}
                  />
                </div>
              )}
            <div className="w-4 h-4 rounded-full bg-blue-600 border-[2.5px] border-white shadow-md" />
          </div>
        </AdvancedMarker>
      )}

      {/* Route origin pin (only when distinct from live GPS puck) */}
      {origin && origin.source !== 'gps' && (
        <AdvancedMarker
          position={origin.location}
          title={`Origin: ${origin.label}`}
          zIndex={80}
        >
          <div className="flex items-center justify-center w-7 h-7 rounded-full bg-blue-600 border-2 border-white shadow-md text-white text-xs font-bold">
            A
          </div>
        </AdvancedMarker>
      )}

      {/* Route destination pin */}
      {destination && (
        <AdvancedMarker
          position={destination.location}
          title={`Destination: ${destination.label}`}
          zIndex={90}
        >
          <div className="flex flex-col items-center">
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-red-600 border-2 border-white shadow-md text-white">
              <Flag className="w-3.5 h-3.5" />
            </div>
            <div
              className="w-0 h-0 -mt-0.5"
              style={{
                borderLeft: '5px solid transparent',
                borderRight: '5px solid transparent',
                borderTop: '7px solid #dc2626',
              }}
            />
          </div>
        </AdvancedMarker>
      )}

      {/* Saved user waypoints */}
      {waypoints.map((wp) => (
        <AdvancedMarker
          key={wp.id}
          position={{lat: wp.lat, lng: wp.lng}}
          title={wp.name}
          zIndex={70}
          onClick={() => onSelectWaypoint(wp.id)}
        >
          <button
            type="button"
            aria-label={`Open waypoint ${wp.name}`}
            className={`flex items-center justify-center w-7 h-7 rounded-full border-2 border-white shadow-md transition-transform hover:scale-110 cursor-pointer ${
              selectedWaypointId === wp.id
                ? 'bg-slate-900 text-white scale-110'
                : 'bg-teal-700 text-white'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
          </button>
        </AdvancedMarker>
      ))}

      {/* Waypoint detail InfoWindow */}
      {selectedWaypoint && (
        <InfoWindow
          position={{lat: selectedWaypoint.lat, lng: selectedWaypoint.lng}}
          pixelOffset={[0, -32]}
          onCloseClick={() => onSelectWaypoint(null)}
        >
          <div className="min-w-[210px] max-w-[260px] p-1 text-slate-900 font-sans">
            <div className="text-sm font-semibold text-slate-900 leading-snug">
              {selectedWaypoint.name}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {selectedWaypoint.category}
            </div>
            {selectedWaypoint.note && (
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                {selectedWaypoint.note}
              </p>
            )}
            <div className="font-mono text-[11px] tabular-nums text-slate-600 mt-2">
              {formatCoordinatePair(
                selectedWaypoint.lat,
                selectedWaypoint.lng,
                coordFormat
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  onNavigateTo(
                    selectedWaypoint.name,
                    {lat: selectedWaypoint.lat, lng: selectedWaypoint.lng},
                    'pin'
                  );
                  onSelectWaypoint(null);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors whitespace-nowrap"
              >
                <Navigation className="w-3 h-3" />
                Route
              </button>
              <button
                type="button"
                onClick={() => {
                  onMoveMockHere({
                    lat: selectedWaypoint.lat,
                    lng: selectedWaypoint.lng,
                  });
                  onSelectWaypoint(null);
                }}
                title="Set mock GPS location to this waypoint"
                className="inline-flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 rounded hover:bg-blue-100 transition-colors whitespace-nowrap"
              >
                <LocateFixed className="w-3 h-3" />
                Mock
              </button>
              <button
                type="button"
                onClick={() =>
                  onCopyCoords(
                    formatCoordinatePair(
                      selectedWaypoint.lat,
                      selectedWaypoint.lng,
                      coordFormat
                    )
                  )
                }
                aria-label="Copy waypoint coordinates"
                className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteWaypoint(selectedWaypoint.id);
                  onSelectWaypoint(null);
                }}
                aria-label="Delete waypoint"
                className="p-1.5 text-red-600 bg-red-50 rounded hover:bg-red-100 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </InfoWindow>
      )}

      {/* Dropped map inspection pin */}
      {droppedPin && (
        <>
          <AdvancedMarker
            position={droppedPin}
            title="Selected map point"
            zIndex={85}
          >
            <div className="w-4 h-4 rounded-full bg-slate-900 border-2 border-white shadow-md" />
          </AdvancedMarker>
          <InfoWindow
            position={droppedPin}
            pixelOffset={[0, -16]}
            onCloseClick={onCloseDroppedPin}
          >
            <div className="min-w-[230px] p-1 text-slate-900 font-sans">
              <div className="text-xs font-semibold text-slate-900">
                Selected Point
              </div>
              <div className="font-mono text-[11px] tabular-nums text-slate-600 mt-1">
                {formatCoordinatePair(
                  droppedPin.lat,
                  droppedPin.lng,
                  coordFormat
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    onNavigateTo(
                      `${droppedPin.lat.toFixed(4)}, ${droppedPin.lng.toFixed(4)}`,
                      droppedPin,
                      'map'
                    );
                    onCloseDroppedPin();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 rounded hover:bg-blue-700 transition-colors whitespace-nowrap"
                >
                  <Navigation className="w-3 h-3" />
                  Route
                </button>
                <button
                  type="button"
                  onClick={() => onSaveDroppedPin(droppedPin)}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 rounded hover:bg-slate-200 transition-colors whitespace-nowrap"
                >
                  <Bookmark className="w-3 h-3" />
                  Save Pin
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onCopyCoords(
                      formatCoordinatePair(
                        droppedPin.lat,
                        droppedPin.lng,
                        coordFormat
                      )
                    )
                  }
                  aria-label="Copy dropped pin coordinates"
                  className="p-1.5 text-slate-600 bg-slate-100 rounded hover:bg-slate-200 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onMoveMockHere(droppedPin);
                  onCloseDroppedPin();
                }}
                className="mt-1.5 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200/80 rounded transition-colors whitespace-nowrap"
              >
                <LocateFixed className="w-3 h-3" />
                Set Mock Location Here
              </button>
            </div>
          </InfoWindow>
        </>
      )}
    </>
  );
}
