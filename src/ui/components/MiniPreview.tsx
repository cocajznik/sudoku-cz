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
  // Obrysy klecí: úsečka na každé hraně mezi buňkami různých klecí (vnitřně odsazené).
  const cageLines = [];
  if (cages?.length) {
    const owner = new Int16Array(81).fill(-1);
    cages.forEach((c, k) => c.cells.forEach((i) => (owner[i] = k)));
    const d = 1.4;
    for (let i = 0; i < 81; i++) {
      const r = Math.floor(i / 9);
      const c = i % 9;
      const x0 = c * 10 + d;
      const x1 = c * 10 + 10 - d;
      const y0 = r * 10 + d;
      const y1 = r * 10 + 10 - d;
      if (r === 0 || owner[i - 9] !== owner[i]) cageLines.push(<line x1={x0} y1={y0} x2={x1} y2={y0} class="mp-cage" />);
      if (r === 8 || owner[i + 9] !== owner[i]) cageLines.push(<line x1={x0} y1={y1} x2={x1} y2={y1} class="mp-cage" />);
      if (c === 0 || owner[i - 1] !== owner[i]) cageLines.push(<line x1={x0} y1={y0} x2={x0} y2={y1} class="mp-cage" />);
      if (c === 8 || owner[i + 1] !== owner[i]) cageLines.push(<line x1={x1} y1={y0} x2={x1} y2={y1} class="mp-cage" />);
    }
  }
  return (
    <svg class="mini-preview" viewBox="0 0 90 90" aria-hidden="true">
      <rect x="0" y="0" width="90" height="90" class="mp-bg" />
      {lines}
      {cageLines}
      <rect x="0.5" y="0.5" width="89" height="89" class="mp-frame" />
      {cells}
    </svg>
  );
}
