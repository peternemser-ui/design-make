import { useId } from 'react';
import type { PlacedCut, StockItem } from '@dm/core';
import { formatPct } from '../lib/format.js';
import { materialTint } from '../three/tints.js';

/**
 * One purchased stick or sheet, drawn to scale with its placed cuts. The
 * uncut area reads as hatched waste; each cut is tinted by its material and
 * labeled with the part it becomes (or a tooltip when it is too small).
 */
export function NestingPiece({
  stock,
  cuts,
  wasteFraction,
  pieceIndex,
  pieceCount,
}: {
  stock: StockItem;
  cuts: PlacedCut[];
  wasteFraction: number;
  pieceIndex: number;
  pieceCount: number;
}) {
  const hatchId = useId();
  const linear = stock.form === 'linear';
  const length = stock.lengthMm ?? 0;
  // Linear stock is drawn as a bar whose height is its cross-section (with a
  // floor so labels fit); sheets/slabs use their true width.
  const visualH = linear ? Math.max(stock.sectionA ?? 60, length * 0.045, 60) : (stock.widthMm ?? 0);

  if (length <= 0 || visualH <= 0) {
    return (
      <p className="text-muted text-[12.5px]">
        {stock.name}: no drawable dimensions on this stock item.
      </p>
    );
  }

  const stroke = Math.max(length, visualH) / 420;
  const fontSize = Math.min(Math.max(length, visualH) / 38, visualH * 0.4);
  const hatchStep = Math.max(length, visualH) / 40;

  return (
    <figure className="mb-4">
      <figcaption className="flex items-baseline justify-between gap-3 mb-1">
        <span className="text-[13px]">
          {stock.name}
          {pieceCount > 1 ? (
            <span className="text-muted"> — piece {pieceIndex + 1} of {pieceCount}</span>
          ) : null}
        </span>
        <span className="text-[12px] text-muted mono">{formatPct(wasteFraction)} waste</span>
      </figcaption>
      <svg
        viewBox={`${-stroke} ${-stroke} ${length + 2 * stroke} ${visualH + 2 * stroke}`}
        width="100%"
        role="img"
        aria-label={`${stock.name}: ${cuts.length} cuts, ${formatPct(wasteFraction)} waste`}
        style={{ display: 'block', maxHeight: linear ? 72 : 360 }}
      >
        <defs>
          <pattern
            id={hatchId}
            patternUnits="userSpaceOnUse"
            width={hatchStep}
            height={hatchStep}
            patternTransform="rotate(45)"
          >
            <line
              x1={0}
              y1={0}
              x2={0}
              y2={hatchStep}
              style={{ stroke: 'var(--line)', strokeWidth: hatchStep / 5 }}
            />
          </pattern>
        </defs>
        {/* stock outline: uncut area = waste */}
        <rect x={0} y={0} width={length} height={visualH} style={{ fill: 'var(--well)' }} />
        <rect x={0} y={0} width={length} height={visualH} fill={`url(#${hatchId})`} />
        {cuts.map((cut, i) => {
          const r = cut.requirement;
          const w = cut.rotated ? (r.finalWidth ?? r.finalLength) : r.finalLength;
          const h = linear
            ? visualH
            : cut.rotated
              ? r.finalLength
              : (r.finalWidth ?? visualH);
          const y = linear ? 0 : (cut.y ?? 0);
          const tint = materialTint(r.material);
          const label = `${r.partId}${r.copyIndex > 0 ? ` (${r.copyIndex + 1})` : ''}`;
          const dims = linear
            ? `${Math.round(r.finalLength)} mm`
            : `${Math.round(r.finalLength)} × ${Math.round(r.finalWidth ?? 0)} mm`;
          const fits = w > fontSize * (label.length * 0.62) && h > fontSize * 1.4;
          return (
            <g key={`${r.partId}-${r.copyIndex}-${i}`}>
              <rect
                x={cut.x}
                y={y}
                width={w}
                height={h}
                style={{
                  fill: `color-mix(in srgb, ${tint.hex} 55%, var(--panel))`,
                  stroke: 'var(--line-strong)',
                  strokeWidth: stroke,
                }}
              >
                <title>{`${label} — ${dims}`}</title>
              </rect>
              {fits ? (
                <text
                  x={cut.x + w / 2}
                  y={y + h / 2 + fontSize * 0.36}
                  textAnchor="middle"
                  fontSize={fontSize}
                  style={{ fill: 'var(--ink)', fontFamily: 'var(--font-mono)' }}
                >
                  {label}
                </text>
              ) : null}
            </g>
          );
        })}
        <rect
          x={0}
          y={0}
          width={length}
          height={visualH}
          style={{ fill: 'none', stroke: 'var(--line-strong)', strokeWidth: stroke * 1.5 }}
        />
      </svg>
    </figure>
  );
}
