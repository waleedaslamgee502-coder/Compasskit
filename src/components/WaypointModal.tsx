import {FormEvent, useState} from 'react';
import {X} from 'lucide-react';
import {CoordFormat, LatLng, WaypointCategory} from '../types/gps';
import {formatCoordinatePair} from '../utils/geo';

interface WaypointModalProps {
  location: LatLng;
  coordFormat: CoordFormat;
  defaultName?: string;
  onSave: (data: {
    name: string;
    note: string;
    category: WaypointCategory;
    lat: number;
    lng: number;
  }) => void;
  onClose: () => void;
}

const CATEGORIES: WaypointCategory[] = [
  'Favorite',
  'Parking',
  'Trail',
  'Meeting',
];

/**
 * Clean modal dialog for saving a custom GPS waypoint or dropped map pin.
 */
export function WaypointModal({
  location,
  coordFormat,
  defaultName = '',
  onSave,
  onClose,
}: WaypointModalProps) {
  const [name, setName] = useState(defaultName);
  const [note, setNote] = useState('');
  const [category, setCategory] = useState<WaypointCategory>('Favorite');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave({
      name: trimmed,
      note: note.trim(),
      category,
      lat: location.lat,
      lng: location.lng,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-waypoint-title"
    >
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2
            id="save-waypoint-title"
            className="text-base font-semibold text-slate-900"
          >
            Save Waypoint
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="font-mono text-xs tabular-nums text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            {formatCoordinatePair(location.lat, location.lng, coordFormat)}
          </div>

          <div>
            <label
              htmlFor="wp-name"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Name
            </label>
            <input
              id="wp-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Trailhead, Parked Car, Basecamp..."
              autoFocus
              required
              className="w-full h-10 px-3 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Category
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    category === cat
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="wp-note"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Note (optional)
            </label>
            <textarea
              id="wp-note"
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Gate code, landmark, elevation reminder..."
              className="w-full p-3 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              Save Pin
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
