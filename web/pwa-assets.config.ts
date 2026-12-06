import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

// Regenerate icons with: pnpm icons
export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: {
      ...minimal2023Preset.maskable,
      resizeOptions: { background: '#0f0f10' },
    },
    apple: {
      ...minimal2023Preset.apple,
      resizeOptions: { background: '#0f0f10' },
    },
  },
  images: ['public/icon.svg'],
})
