/**
 * Lightweight charts (no chart library): SVG donut, CSS-3D columns, horizontal bars.
 * Every chart exposes its data as text for assistive technologies.
 */

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function Donut({ slices, centerLabel }: { slices: Slice[]; centerLabel: string }) {
  const total = slices.reduce((s, x) => s + x.value, 0);
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const summary = slices.map((s) => `${s.label} ${s.value}`).join(', ');

  return (
    <div className="donut-wrap">
      <svg className="donut" viewBox="0 0 140 140" role="img" aria-label={`Répartition : ${summary}`}>
        <circle cx="70" cy="70" r={radius} className="donut-track" />
        {slices.map((s) => {
          const length = total === 0 ? 0 : (s.value / total) * circumference;
          const circle = (
            <circle
              key={s.label}
              cx="70"
              cy="70"
              r={radius}
              className="donut-slice"
              stroke={s.color}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
            />
          );
          offset += length;
          return circle;
        })}
        <text x="70" y="68" textAnchor="middle" className="donut-total">
          {total}
        </text>
        <text x="70" y="88" textAnchor="middle" className="donut-caption">
          {centerLabel}
        </text>
      </svg>
      <ul className="legend">
        {slices.map((s) => (
          <li key={s.label}>
            <span className="legend-dot" style={{ background: s.color }} aria-hidden="true" />
            <span>{s.label}</span>
            <strong>{s.value}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Isometric 3D columns built with CSS transforms (front, side and top faces). */
export function Columns3D({ points, label }: { points: Array<{ label: string; value: number }>; label: string }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  return (
    <figure className="columns3d-figure">
      <div className="columns3d" role="img" aria-label={`${label} : ${points.map((p) => `${p.label} ${p.value}`).join(', ')}`}>
        {points.map((p) => (
          <div className="col3d" key={p.label} style={{ '--h': `${Math.max(4, (p.value / max) * 100)}%` } as React.CSSProperties}>
            <div className="col3d-bar">
              <span className="face front" />
              <span className="face side" />
              <span className="face top" />
              <span className="col3d-value">{p.value}</span>
            </div>
            <span className="col3d-label">{p.label.slice(8, 10)}/{p.label.slice(5, 7)}</span>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function Bars({ rows }: { rows: Array<{ label: string; value: number }> }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (rows.length === 0) return <p className="muted">Aucune donnée sur la période.</p>;
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label}>
          <span className="bar-label">{r.label}</span>
          <span className="bar-track">
            <span className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
          <span className="bar-value">{r.value}</span>
        </li>
      ))}
    </ul>
  );
}
