import type { Config } from 'tailwindcss';

export default {
  content: ['./client/index.html', './client/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0D1528',
        card: '#16213A',
        'card-high': '#283044',
        line: '#283044',
        'line-strong': '#3F465C',
        ink: '#F5F7FF',
        muted: '#A9B4CF',
        brand: '#3B6CFF',
        'brand-dark': '#00277F',
        'brand-ink': '#DCE1FF',
        live: '#FF4D3D',
        'live-dark': '#690002',
        'live-ink': '#FFDAD5',
        boundary: '#FFC800',
        'boundary-dark': '#3E2E00',
        'boundary-ink': '#FFDF92',
        ok: '#22B455',
        'ok-dark': '#003914',
        'ok-ink': '#C5FFC8'
      },
      fontFamily: {
        display: ['Archivo', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif']
      }
    }
  },
  plugins: []
} satisfies Config;
