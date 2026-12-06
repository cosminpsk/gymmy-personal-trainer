// Hand-drawn simplified anatomy on a 200 × 420 viewBox per view, centre line
// at x = 100. Shapes are drawn for the figure's left half (image left) and
// mirrored for the right. Paths use absolute M/L/C/Q/Z commands only.

/** Mirrors a path around x = 100. */
export function mirror(d: string): string {
  let isX = true
  return d.replace(/[MLCQZ]|-?\d*\.?\d+/g, (tok) => {
    if (/[A-Z]/.test(tok)) {
      isX = true
      return tok
    }
    const v = isX ? String(Math.round((200 - Number(tok)) * 10) / 10) : tok
    isX = !isX
    return v
  })
}

const both = (d: string) => [d, mirror(d)]

/** Silhouette pieces (head, neck, torso, arms, legs). Same for front and back. */
export const SILHOUETTE: string[] = [
  'M 100 8 C 112 8 120 18 120 32 C 120 46 112 56 100 56 C 88 56 80 46 80 32 C 80 18 88 8 100 8 Z',
  'M 90 50 L 110 50 L 113 68 L 87 68 Z',
  ...both('M 100 62 L 89 64 C 79 69 66 72 58 76 C 61 92 63 112 65 132 C 67 160 68 190 70 214 C 65 228 63 242 65 258 L 100 258 Z'),
  ...both('M 59 75 C 46 77 38 89 37 106 C 37 128 39 150 41 168 C 35 188 31 212 33 240 C 33 250 33 258 37 266 C 43 270 47 262 47 250 C 51 232 56 210 58 190 C 62 170 63 150 63 130 C 63 110 63 92 59 75 Z'),
  ...both('M 66 214 C 62 250 63 290 69 322 C 69 352 71 382 73 402 C 70 409 69 415 76 417 L 92 417 C 95 411 95 405 94 399 C 96 372 98 346 96 326 C 98 302 99 272 99 252 L 99 214 Z'),
]

export const FRONT: Record<string, string[]> = {
  front_delts: both('M 60 75 C 66 79 68 87 64 97 C 60 107 56 115 52 122 C 50 112 50 100 52 90 C 54 83 56 78 60 75 Z'),
  side_delts: both('M 59 75 C 51 76 44 81 41 92 C 39 102 40 114 43 124 L 52 122 C 50 112 50 100 52 90 C 54 83 56 78 59 75 Z'),
  chest: both('M 98.5 80 L 98.5 128 C 90 135 77 135 67 127 C 63 118 63 105 65 97 C 69 87 78 81 90 79 Z'),
  biceps: both('M 51 125 C 57 129 61 141 60 156 C 58 166 54 171 50 171 C 45 169 42 159 42 147 C 42 137 45 129 51 125 Z'),
  forearms: both('M 49 175 C 56 177 57 192 54 210 C 52 224 48 236 45 242 L 37 240 C 35 224 35 206 38 191 C 40 181 44 176 49 175 Z'),
  abs: both('M 98.5 138 L 98.5 212 C 92 214 86 212 83 207 L 81 144 C 86 140 92 138 98.5 138 Z'),
  obliques: both('M 79 142 L 81 207 C 78 211 74 213 71 214 C 70 196 69 172 67 150 C 67 140 70 134 73 131 C 75 136 77 140 79 142 Z'),
  hip_flexors: both('M 71 215 C 80 221 90 231 97 243 L 97 252 C 89 243 80 234 72 227 Z'),
  quads: both('M 71 230 C 80 239 87 246 91 251 C 89 271 89 297 89 316 C 85 322 78 322 74 316 C 68 296 65 262 71 230 Z'),
  adductors: both('M 92 251 C 96 255 98 259 98 266 C 98 284 96 299 92 313 C 91 296 90 272 92 251 Z'),
}

export const BACK: Record<string, string[]> = {
  traps: both('M 100 57 C 94 66 82 72 63 76 C 75 81 86 91 93 110 L 98.5 124 L 98.5 57 Z'),
  rear_delts: both('M 60 76 C 51 77 43 84 41 96 C 42 104 44 110 46 116 C 50 104 56 96 64 92 C 64 86 62 80 60 76 Z'),
  side_delts: both('M 41 97 C 39 107 40 116 43 124 L 46 117 C 44 111 42 104 41 97 Z'),
  triceps: both('M 47 119 C 55 121 60 133 60 149 C 60 161 56 169 50 171 C 44 169 42 157 42 145 C 42 133 43 125 47 119 Z'),
  forearms: both('M 49 175 C 56 177 57 192 54 210 C 52 224 48 236 45 242 L 37 240 C 35 224 35 206 38 191 C 40 181 44 176 49 175 Z'),
  lats_upper_back: both('M 65 93 C 77 97 88 105 93 113 L 98.5 127 L 98.5 151 C 92 168 84 186 78 197 C 74 181 70 161 67 141 C 65 125 63 109 65 93 Z'),
  lower_back: both('M 98.5 154 L 98.5 213 C 92 213 86 211 82 207 C 80 201 80 196 80 193 C 86 185 92 171 98.5 154 Z'),
  glutes: both('M 98.5 217 C 92 215 80 215 72 219 C 66 229 66 245 70 255 C 78 263 90 263 98.5 259 Z'),
  hamstrings: both('M 70 259 C 78 265 90 265 96 263 C 96 285 94 305 90 319 C 84 323 78 323 74 319 C 68 299 66 279 70 259 Z'),
  calves: both('M 74 331 C 80 327 88 327 92 331 C 96 345 96 363 92 377 C 88 385 80 385 76 377 C 72 363 70 345 74 331 Z'),
}
