import {ChangeEvent, useCallback, useEffect, useRef, useState} from 'react';
import {useMapsLibrary} from '@vis.gl/react-google-maps';
import {Loader2, MapPin, Search, X} from 'lucide-react';
import {useAutocompleteSuggestions} from '../hooks/useAutocompleteSuggestions';
import {LatLng, RouteEndpoint} from '../types/gps';
import {isQuotaError} from '../utils/geo';

interface PlaceSearchInputProps {
  id: string;
  label: string;
  placeholder: string;
  valueLabel: string;
  onSelect: (endpoint: RouteEndpoint) => void;
  onClear?: () => void;
  originBias?: LatLng | null;
  dotColor?: 'blue' | 'red';
  rightAction?: React.ReactNode;
}

/**
 * Custom Places API (New) autocomplete search input backed by
 * AutocompleteSuggestion and Place.fetchFields with session token reuse.
 */
export function PlaceSearchInput({
  id,
  label,
  placeholder,
  valueLabel,
  onSelect,
  onClear,
  originBias,
  dotColor = 'red',
  rightAction,
}: PlaceSearchInputProps) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState(valueLabel);
  const [isOpen, setIsOpen] = useState(false);
  const [isFetchingDetails, setIsFetchingDetails] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const {suggestions, isLoading, error, retry, resetSession} =
    useAutocompleteSuggestions(isOpen ? query : '', originBias);

  // Sync displayed text whenever parent updates the selected endpoint
  useEffect(() => {
    setQuery(valueLabel);
  }, [valueLabel]);

  // Close dropdown on outside click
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

  const handleInputChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setQuery(e.target.value);
    setFetchError(null);
    setIsOpen(true);
  }, []);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      const pred = suggestion.placePrediction;
      if (!placesLib || !pred) return;

      setIsFetchingDetails(true);
      setFetchError(null);
      try {
        const place = pred.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });

        const loc = place.location;
        if (!loc) {
          setFetchError('No coordinates available for this place.');
          return;
        }

        const lat = typeof loc.lat === 'function' ? loc.lat() : Number(loc.lat);
        const lng = typeof loc.lng === 'function' ? loc.lng() : Number(loc.lng);
        const displayLabel =
          place.displayName ||
          pred.mainText?.text ||
          pred.text?.text ||
          'Selected place';

        setQuery(displayLabel);
        setIsOpen(false);
        resetSession();
        onSelect({
          label: displayLabel,
          location: {lat, lng},
          source: 'search',
        });
      } catch (err: unknown) {
        console.error('Place detail fetch halted:', err);
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setFetchError('Unable to load place coordinates.');
      } finally {
        setIsFetchingDetails(false);
      }
    },
    [onSelect, placesLib, resetSession]
  );

  const handleClear = () => {
    setQuery('');
    setFetchError(null);
    setIsOpen(false);
    resetSession();
    onClear?.();
  };

  const showDropdown =
    isOpen &&
    query.trim().length >= 2 &&
    (isLoading || suggestions.length > 0 || error != null);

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
        {isFetchingDetails ? (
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

      {fetchError && (
        <p className="mt-1 text-xs text-red-600" role="alert">
          {fetchError}
        </p>
      )}

      {showDropdown && (
        <div
          className="absolute z-40 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden max-h-60 overflow-y-auto gps-panel-scroll"
          role="listbox"
          aria-label={`${label} suggestions`}
        >
          {isLoading && suggestions.length === 0 && (
            <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Searching places...</span>
            </div>
          )}

          {error && (
            <div className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs text-red-700 bg-red-50">
              <span>Search unavailable.</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold underline whitespace-nowrap shrink-0 hover:text-red-900"
              >
                Retry
              </button>
            </div>
          )}

          {suggestions.map((suggestion, idx) => {
            const pred = suggestion.placePrediction;
            if (!pred) return null;
            const mainText = pred.mainText?.text ?? pred.text?.text ?? '';
            if (!mainText) return null;
            const secondaryText = pred.secondaryText?.text ?? '';
            return (
              <button
                key={pred.placeId || `${mainText}-${idx}`}
                type="button"
                role="option"
                aria-selected="false"
                onClick={() => {
                  void handleSelectSuggestion(suggestion);
                }}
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
