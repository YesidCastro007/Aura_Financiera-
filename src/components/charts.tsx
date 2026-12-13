import { useState } from 'react';
import { money } from '../lib/format';

/**
 * Gráfica de líneas SVG ligera y responsiva (sin librerías).
 * Cada serie tiene su color de token CSS; el cursor muestra valores al tocar/pasar.
 */
export interface Series {
  name: string;
  values: number[];
  tone: 'accent' | 'muted' | 'pos' | 'warn';
  dashed?: boolean;
}

export function LineChart({ series, xLabels, height = 200, currency = 'COP', xTitle }: { series: Series[]; xLabels: string[]; height?: number; currency?: string; xTitle?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const pad = { l: 8, r: 8, t: 12, b: 26 };
  const n = Math.max(...series.map((s) => s.values.length), 2);
  const max = Math.max(1, ...series.flatMap((s) => s.values.filter(Number.isFinite)));
  const x = (i: number) => pad.l + (i / (n - 1)) * (W - pad.l - pad.r);
  const y = (v: number) => pad.t + (1 - v / max) * (H - pad.t - pad.b);
  const ticks = [0.25, 0.5, 0.75, 1];
  const labelEvery = Math.ceil(n / 6);

  const onMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((rel - pad.l) / (W - pad.l - pad.r)) * (n - 1));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" onPointerMove={onMove} onPointerLeave={() => setHover(null)} role="img" aria-label={series.map((s) => s.name).join(' vs ')}>
        {ticks.map((t) => (
          <line key={t} x1={pad.l} x2={W - pad.r} y1={y(max * t)} y2={y(max * t)} className="grid" />
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={y(0)} y2={y(0)} className="axis" />
        {series.map((s) => (
          <polyline
            key={s.name}
            className={`line line-${s.tone}`}
            strokeDasharray={s.dashed ? '5 5' : undefined}
            points={s.values.map((v, i) => `${x(i)},${y(Math.max(0, v))}`).join(' ')}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {xLabels.map((l, i) =>
          (i % labelEvery === 0 && n - 1 - i >= labelEvery / 2) || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - 8} className="tick" textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
              {l}
            </text>
          ) : null,
        )}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} className="cursor" vectorEffect="non-scaling-stroke" />}
      </svg>
      <figcaption className="chart-legend">
        {series.map((s) => (
          <span key={s.name} className={`legend legend-${s.tone}`}>
            <i />
            {s.name}
            {hover !== null && s.values[hover] !== undefined && <b>{money(s.values[hover], currency, true)}</b>}
          </span>
        ))}
        {hover !== null && <span className="legend-x">{xTitle ? `${xTitle} ` : ''}{xLabels[hover]}</span>}
      </figcaption>
    </figure>
  );
}
