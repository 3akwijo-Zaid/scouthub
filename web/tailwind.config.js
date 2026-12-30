/** ScoutHub design tokens: colours are CSS variables defined in src/styles/index.css. */
/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--sh-${name}) / <alpha-value>)`

export default {
  // paths relative to this file, not to the current directory
  content: { relative: true, files: ['./index.html', './src/**/*.{ts,tsx}'] },
  theme: {
    extend: {
      colors: {
        bg: token('bg'),
        surface: token('surface'),
        mist: token('mist'),
        raised: token('raised'),
        line: token('line'),
        fg: token('fg'),
        muted: token('muted'),
        accent: token('accent'),
        action: token('action'),
        pitch: token('pitch'),
        sky: token('sky'),
        blue: token('blue'),
        up: token('up'),
        down: token('down'),
        warn: token('warn'),
      },
      fontFamily: {
        sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        display: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        // one scale for the whole app
        note: ['0.8125rem', { lineHeight: '1.45' }],
        body: ['0.9375rem', { lineHeight: '1.55' }],
        section: ['1.3125rem', { lineHeight: '1.25' }],
        title: ['clamp(2.25rem, 4.6vw, 4rem)', { lineHeight: '0.98' }],
      },
      borderRadius: { control: '7px', panel: '12px' },
      // Height tiers, so full-screen pages (login, sign-up) compact instead of overflowing.
      // Declared after the width screens, so `short:` wins over `lg:` when both match.
      screens: {
        short: { raw: '(max-height: 860px)' },
        tiny: { raw: '(max-height: 700px)' },
      },
    },
  },
  plugins: [],
}
