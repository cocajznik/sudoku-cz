import type { Cage } from '../../engine/types';

/** Malý náhled mřížky pro seznam her (SVG, 90 × 90 jednotek). */
export function MiniPreview({ givens, values, cages }: { givens: string; values: string; cages?: Cage[] }) {
  const cells = [];
  for (let i = 0; i < 81; i++) {
    const v = values[i];
    if (v === '0') continue;
    const x = (i % 9) * 10 + 5;
    const y = Math.floor(i / 9) * 10 + 8.6;
    cells.push(
      <text x={x} y={y} class={givens[i] !== '0' ? 'mp-given' : 'mp-user'}>
        {v}
      </text>,
    );
  }
  const lines = [];
  for (let k = 1; k < 9; k++) {
    const cls = k % 3 === 0 ? 'mp-thick' : 'mp-thin';
    lines.push(<line x1={k * 10} y1={0} x2={k * 10} y2={90} class={cls} />);
    lines.push(<line x1={0} y1={k * 10} x2={90} y2={k * 10} class={cls} />);
  }
  return (
    <svg class="mini-preview" viewBox="0 0 90 90" aria-hidden="true">
      <rect x="0" y="0" width="90" height="90" class="mp-bg" />
      {cages && cages.length > 0 && <rect x="0" y="0" width="90" height="90" class="mp-killer" />}
      {lines}
      <rect x="0.5" y="0.5" width="89" height="89" class="mp-frame" />
      {cells}
    </svg>
  );
}
