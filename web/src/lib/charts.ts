// Small helpers for the hand-drawn SVG charts (no chart library).

export function scaleLinear(domain: [number, number], range: [number, number]) {
  const [d0, d1] = domain
  const [r0, r1] = range
  if (d1 === d0) return () => (r0 + r1) / 2
  const k = (r1 - r0) / (d1 - d0)
  return (v: number) => r0 + (v - d0) * k
}

// Round tick values (steps of 1, 2, 2.5 or 5 × 10^n) that cover [min, max].
export function niceTicks(min: number, max: number, count: number): number[] {
  if (max < min) [min, max] = [max, min]
  if (max === min) {
    const pad = Math.abs(min) > 0 ? Math.abs(min) * 0.02 : 1
    min -= pad
    max += pad
  }
  const raw = (max - min) / Math.max(1, count)
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag
  const lo = Math.floor(min / step) * step
  const hi = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toFixed(10)))
  return out
}

export function linePath(points: { x: number; y: number }[]): string {
  return points.map((p, i) => `${i ? 'L' : 'M'}${round(p.x)},${round(p.y)}`).join('')
}

const round = (n: number) => Math.round(n * 10) / 10
