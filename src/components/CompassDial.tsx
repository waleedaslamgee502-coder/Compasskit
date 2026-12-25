import {formatCardinal} from '../utils/geo';

interface CompassDialProps {
  heading: number | null;
  size?: number;
}

/**
 * Compact precision compass needle visualizing live GPS heading degrees.
 */
export function CompassDial({heading, size = 56}: CompassDialProps) {
  const hasHeading = heading != null && Number.isFinite(heading);
  const rotation = hasHeading ? heading : 0;
  const cardinal = formatCardinal(heading);

  return (
    <div
      className="flex flex-col items-center justify-center shrink-0"
      aria-label={
        hasHeading
          ? `Heading ${Math.round(rotation)} degrees ${cardinal}`
          : 'Heading unavailable'
      }
    >
      <div
        className="relative flex items-center justify-center rounded-full border border-slate-200 bg-slate-50"
        style={{width: size, height: size}}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 64 64"
          className="absolute inset-0"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="27"
            fill="none"
            stroke="#e2e8f0"
            strokeWidth="1"
          />
          <text
            x="32"
            y="12"
            textAnchor="middle"
            fill="#64748b"
            fontSize="7"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            N
          </text>
          <text
            x="32"
            y="57"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="6.5"
            fontFamily="JetBrains Mono, monospace"
          >
            S
          </text>
          <text
            x="55"
            y="34.5"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="6.5"
            fontFamily="JetBrains Mono, monospace"
          >
            E
          </text>
          <text
            x="9"
            y="34.5"
            textAnchor="middle"
            fill="#94a3b8"
            fontSize="6.5"
            fontFamily="JetBrains Mono, monospace"
          >
            W
          </text>
          <g
            style={{
              transformOrigin: '32px 32px',
              transform: `rotate(${rotation}deg)`,
              transition: 'transform 180ms cubic-bezier(0.16, 1, 0.3, 1)',
              opacity: hasHeading ? 1 : 0.35,
            }}
          >
            <polygon points="32,14 37,33 32,29 27,33" fill="#0d6efd" />
            <polygon points="32,50 36,33 32,29 28,33" fill="#cbd5e1" />
            <circle cx="32" cy="32" r="2.5" fill="#0f172a" />
          </g>
        </svg>
      </div>
    </div>
  );
}
