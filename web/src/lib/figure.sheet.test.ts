// Dev aid, skipped by default: VITE_SHEET=1 pnpm vitest run figure.sheet
// prints an SVG contact sheet (every move at 8 moments) between markers.
import { it } from 'vitest'
import { figure, type Shape } from './figure'
import { MOVES } from './moves'
import { FLOOR, VIEW, cycleMs } from './rig'
import { fromExercise } from './muscles'
import catalog from '../../../internal/catalog/catalog.json'

function svg(shapes: Shape[]): string {
  return shapes
    .map((s) => {
      switch (s.k) {
        case 'floor':
          return `<line x1="0" x2="${VIEW.w}" y1="${FLOOR}" y2="${FLOOR}" stroke="#2f3742" stroke-width="2"/>`
        case 'rect':
          return `<rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="3" fill="#2f3742"/>`
        case 'seg':
          return `<line x1="${s.a.x}" y1="${s.a.y}" x2="${s.b.x}" y2="${s.b.y}" stroke="${s.fill}" stroke-width="${s.w}" stroke-linecap="round"/>`
        case 'dot':
          return `<circle cx="${s.c.x}" cy="${s.c.y}" r="${s.r}" fill="${s.fill}"/>`
        case 'bell':
          return `<path d="M${s.c.x - 6} ${s.c.y - 6} C ${s.c.x - 7} ${s.c.y - 19}, ${s.c.x + 7} ${s.c.y - 19}, ${s.c.x + 6} ${s.c.y - 6}" fill="none" stroke="#7d8793" stroke-width="3"/><circle cx="${s.c.x}" cy="${s.c.y}" r="${s.r}" fill="#0e1115" stroke="#7d8793" stroke-width="1.5"/>`
      }
    })
    .join('')
}

it.skipIf(!import.meta.env.VITE_SHEET)('contact sheet', () => {
  const N = 8
  const rows = Object.entries(MOVES)
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${N * VIEW.w}" height="${rows.length * (VIEW.h + 20)}" style="background:#222831;font:12px sans-serif">`
  rows.forEach(([id, m], r) => {
    const ex = catalog.exercises.find((e) => e.id === id)!
    const span = cycleMs(m) * (m.perSide ? 2 * (m.cyclesPerSide ?? 1) : 1)
    out += `<text x="6" y="${r * (VIEW.h + 20) + 14}" fill="#ebe7de">${id}</text>`
    for (let i = 0; i < N; i++) {
      const t = m.perSide && i >= N / 2 ? span / 2 + ((i - N / 2) / (N / 2)) * cycleMs(m) : (i / (m.perSide ? N / 2 : N)) * cycleMs(m)
      out += `<g transform="translate(${i * VIEW.w},${r * (VIEW.h + 20) + 20})">${svg(figure(m, fromExercise(ex), t))}<text x="4" y="12" fill="#9aa3ad">${Math.round(t)}ms</text></g>`
    }
  })
  console.log('<<SHEET>>' + out + '</svg><<END>>')
})
