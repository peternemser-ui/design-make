import { formatUsd } from '../lib/format.js';

/**
 * Cost breakdown as pure SVG horizontal bars (no chart library). One measure,
 * one hue (the chart token), direct labels in text tokens, per-bar tooltip
 * via a native <title>. The shopping-list table below is the table view.
 */
export function CostBars({ rows }: { rows: Array<{ label: string; usd: number }> }) {
  const sorted = [...rows].sort((a, b) => b.usd - a.usd);
  const max = Math.max(...sorted.map((r) => r.usd), 0.01);
  const rowH = 30;
  const width = 640;
  const labelW = 180;
  const valueW = 78;
  const barMax = width - labelW - valueW - 12;
  const height = sorted.length * rowH + 6;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width="100%"
      role="img"
      aria-label={`Cost breakdown: ${sorted.map((r) => `${r.label} ${formatUsd(r.usd)}`).join(', ')}`}
      style={{ maxWidth: width, display: 'block', fontFamily: 'var(--font-sans)' }}
    >
      {sorted.map((r, i) => {
        const y = i * rowH + 6;
        const w = Math.max((r.usd / max) * barMax, r.usd > 0 ? 3 : 0);
        return (
          <g key={r.label}>
            <text x={0} y={y + 13} fontSize={13} style={{ fill: 'var(--ink)' }}>
              {r.label.length > 26 ? `${r.label.slice(0, 25)}…` : r.label}
            </text>
            <rect
              x={labelW}
              y={y}
              width={w}
              height={17}
              rx={3}
              style={{ fill: 'var(--chart-fill)' }}
            >
              <title>{`${r.label}: ${formatUsd(r.usd)}`}</title>
            </rect>
            <text
              x={width}
              y={y + 13}
              fontSize={12.5}
              textAnchor="end"
              style={{ fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}
            >
              {formatUsd(r.usd)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
