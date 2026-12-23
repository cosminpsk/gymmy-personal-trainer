// Lucide icons (ISC). Only the icons listed here end up in the bundle.
import {
  ArrowUp, Bell, BookOpen, ChartLine, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, Dumbbell,
  ExternalLink, Flame, Footprints, House, Info, LoaderCircle, Lock, Minus, Pause, Play, Plus, RefreshCw,
  RotateCcw, Ruler, Scale, Settings, SkipBack, SkipForward, Timer, Trash2, Trophy, Undo2, Volume2, VolumeX, WifiOff, X,
  type IconNode,
} from 'lucide'

const all: Record<string, IconNode> = {
  'arrow-up': ArrowUp, bell: Bell, 'book-open': BookOpen, 'chart-line': ChartLine, check: Check, 'chevron-down': ChevronDown,
  'chevron-left': ChevronLeft, 'chevron-right': ChevronRight, 'circle-check': CircleCheck, download: Download,
  dumbbell: Dumbbell, 'external-link': ExternalLink, flame: Flame, footprints: Footprints, house: House, info: Info,
  'loader-circle': LoaderCircle, lock: Lock, minus: Minus, pause: Pause, play: Play, plus: Plus,
  'refresh-cw': RefreshCw, 'rotate-ccw': RotateCcw, ruler: Ruler, scale: Scale, settings: Settings,
  'skip-back': SkipBack, 'skip-forward': SkipForward, timer: Timer, 'trash-2': Trash2, trophy: Trophy, 'undo-2': Undo2,
  'volume-2': Volume2, 'volume-x': VolumeX, 'wifi-off': WifiOff, x: X,
}
const cache = new Map<string, string>()

/** Returns an SVG string for the named icon (falls back to "dumbbell"). */
export function svg(name: string, size = 20, stroke = 2): string {
  const key = `${name}|${size}|${stroke}`
  let out = cache.get(key)
  if (!out) {
    const node = all[name] ?? Dumbbell
    const inner = node
      .map(([tag, attrs]) => `<${tag} ${Object.entries(attrs).filter(([, v]) => v != null).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`)
      .join('')
    out =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
      `fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" ` +
      `stroke-linejoin="round" aria-hidden="true">${inner}</svg>`
    cache.set(key, out)
  }
  return out
}
