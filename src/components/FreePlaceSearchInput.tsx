import {ChangeEvent, useCallback, useEffect, useRef, useState} from 'react';
import {Loader2, MapPin, Search, X} from 'lucide-react';
import {RouteEndpoint} from '../types/gps';

interface NominatimResult {
  place_id: number;
  display_name: string;
  name?: string;
  lat: string;
  lon: string;
}

interface FreePlaceSearchInputProps {
  id: string;
  label: string;
  placeholder: string;
  valueLabel: string;
  onSelect: (endpoint: RouteEndpoint) => void;
  onClear?: () => void;
  dotColor?: 'blue' | 'red';
  rightAction?: React.ReactNode;
}

/**
 * Free OpenStreetMap Nominatim place search input for Free Map mode.
 * Completely independent from Google Maps Platform services.
 */
export function FreePlaceSearchInput({
  id,
  label,
  placeholder,
  valueLabel,
  onSelect,
  onClear,
  dotColor = 'red',
  rightAction,
}: FreePlaceSearchInputProps) {
  const [query, setQuery] = useState(valueLabel);
  const [isOpen, setIsOpen] = useState(false);
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(valueLabel);
  }, [valueLabel]);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  const trimmed = query.trim();

  useEffect(() => {
    if (!isOpen || trimmed.length < 2) {
      setResults([]);
      setIsLoading(false);
      setError(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(
          trimmed
        )}&limit=5`;
        const res = await fetch(url, {
          signal: controller.signal,
          headers: {Accept: 'application/json'},
        });
        if (!res.ok) {
          throw new Error(`Search failed (${res.status})`);
        }
        const data = (await res.json()) as NominatimResult[];
        setResults(Array.isArray(data) ? data : []);
      } catch (err: unknown) {
        if ((err as Error)?.name === 'AbortError') return;
        setResults([]);
        setError('Place search unavailable.');
      } finally {
        setIsLoading(false);
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [isOpen, trimmed, retryCount]);

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setError(null);
    setIsOpen(true);
  }, []);

  const handleSelect = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

    const shortLabel =
      item.name?.trim() ||
      (item.display_name ?? '').split(',')[0]?.trim() ||
      'Selected place';
    setQuery(shortLabel);
    setIsOpen(false);
    setResults([]);
    onSelect({
      label: shortLabel,
      location: {lat, lng},
      source: 'search',
    });
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
    setError(null);
    setIsOpen(false);
    onClear?.();
  };

  const showDropdown =
    isOpen &&
    trimmed.length >= 2 &&
    (isLoading || results.length > 0 || error != null);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between mb-1">
        <label
          htmlFor={id}
          className="text-xs font-medium text-slate-600 select-none"
        >
          {label}
        </label>
        {rightAction}
      </div>
      <div className="relative flex items-center">
        <span
          aria-hidden="true"
          className={`absolute left-3 w-2.5 h-2.5 rounded-full shrink-0 ${
            dotColor === 'blue' ? 'bg-blue-600' : 'bg-red-600'
          }`}
        />
        <input
          id={id}
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => setIsOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full h-10 pl-8 pr-9 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 transition-colors"
        />
        {isLoading ? (
          <Loader2 className="absolute right-2.5 w-4 h-4 text-slate-400 animate-spin" />
        ) : query ? (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="absolute right-2 p-1 text-slate-400 hover:text-slate-700 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : (
          <Search className="absolute right-2.5 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
        )}
      </div>

      {showDropdown && (
        <div
          className="absolute z-40 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden max-h-60 overflow-y-auto gps-panel-scroll"
          role="listbox"
          aria-label={`${label} suggestions`}
        >
          {isLoading && results.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Searching OpenStreetMap...</span>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs text-red-700 bg-red-50">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="font-semibold underline whitespace-nowrap shrink-0 hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {results.map((item) => {
            const parts = (item.display_name ?? '').split(',');
            const mainText = item.name?.trim() || parts[0]?.trim() || 'Place';
            const secondaryText = parts.slice(1).join(',').trim();
            return (
              <button
                key={item.place_id}
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => handleSelect(item)}
                className="w-full text-left flex items-start gap-2.5 px-3 py-2.5 hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none border-b border-slate-100 last:border-b-0 transition-colors"
              >
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-slate-900 truncate">
                    {mainText}
                  </span>
                  {secondaryText && (
                    <span className="block text-xs text-slate-500 truncate">
                      {secondaryText}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
