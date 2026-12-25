import {useMap} from '@vis.gl/react-google-maps';
import {Crosshair, Layers, Minus, Plus} from 'lucide-react';
import {useState} from 'react';
import {GpsReading, MapLayerType} from '../types/gps';

interface MapControlsProps {
  mapLayer: MapLayerType;
  onChangeLayer: (layer: MapLayerType) => void;
  followGps: boolean;
  onToggleFollow: () => void;
  gpsReading: GpsReading | null;
  onStartGps: () => void;
}

const LAYER_OPTIONS: {id: MapLayerType; label: string}[] = [
  {id: 'roadmap', label: 'Map'},
  {id: 'hybrid', label: 'Satellite'},
  {id: 'terrain', label: 'Terrain'},
];

/**
 * Floating bottom-right map controls: layer switcher, recenter/follow GPS,
 * and zoom buttons wired directly to the live Google Map instance.
 */
export function MapControls({
  mapLayer,
  onChangeLayer,
  followGps,
  onToggleFollow,
  gpsReading,
  onStartGps,
}: MapControlsProps) {
  const map = useMap();
  const [layersOpen, setLayersOpen] = useState(false);

  const handleZoomIn = () => {
    if (!map) return;
    map.setZoom((map.getZoom() ?? 12) + 1);
  };

  const handleZoomOut = () => {
    if (!map) return;
    map.setZoom((map.getZoom() ?? 12) - 1);
  };

  const handleLocate = () => {
    if (!gpsReading) {
      onStartGps();
      return;
    }
    if (map) {
      map.panTo({lat: gpsReading.lat, lng: gpsReading.lng});
      if ((map.getZoom() ?? 0) < 15) {
        map.setZoom(16);
      }
    }
    onToggleFollow();
  };

  return (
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
          aria-label={
            gpsReading
              ? followGps
                ? 'Disable GPS follow mode'
                : 'Recenter and follow live GPS'
              : 'Enable live GPS location'
          }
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
          onClick={handleZoomIn}
          aria-label="Zoom in"
          title="Zoom in"
          className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={handleZoomOut}
          aria-label="Zoom out"
          title="Zoom out"
          className="w-10 h-10 flex items-center justify-center text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
