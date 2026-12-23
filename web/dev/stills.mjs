// Dev only: re-renders public/moves/*.webp and src/lib/stills.json from the 3D
// moves. Needs `pnpm dev` running and playwright-core with a Chromium:
//   node dev/stills.mjs [http://127.0.0.1:5173] [part/parts]
// Several parts can run at once; run `node dev/stills.mjs --index` at the end.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs'

const web = new URL('..', import.meta.url).pathname
const dir = `${web}public/moves`
mkdirSync(dir, { recursive: true })

if (process.argv[2] !== '--index') {
  const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core')
  const base = process.argv[2] ?? 'http://127.0.0.1:5173'
  const [part, parts] = (process.argv[3] ?? '0/1').split('/').map(Number)
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM ?? '/usr/bin/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  const p = await b.newPage()
  await p.goto(`${base}/dev/stills.html`)
  await p.waitForFunction(() => window.ready, null, { timeout: 60000 })
  const only = process.env.ONLY?.split(",")
  const ids = (await p.evaluate(() => window.ids)).filter((id, i) => (only ? only.includes(id) : i % parts === part))
  for (const id of ids) {
    const urls = await p.evaluate((i) => window.still(i), id)
    urls.forEach((u, n) => writeFileSync(`${dir}/${id}-${n}.webp`, Buffer.from(u.split(',')[1], 'base64')))
  }
  await b.close()
} else {
  const count = {}
  for (const f of readdirSync(dir).sort()) {
    const m = f.match(/^(.*)-(\d)\.webp$/)
    if (m) count[m[1]] = Math.max(count[m[1]] ?? 0, Number(m[2]) + 1)
  }
  writeFileSync(`${web}src/lib/stills.json`, JSON.stringify(count, null, 1) + '\n')
}
