// Google / Material light theme.
// The components were written against a dark palette (text-white, text-slate-*, bg-ink-*, *-300 accents).
// Rather than rewrite every class, those tokens are remapped here to their light-theme equivalents:
//   white      -> primary text colour (so text-white / border-white/10 / bg-white/5 work on light surfaces)
//   slate-*    -> Google grey text scale (100-300 darkest, 500-600 lightest)
//   ink-*      -> surfaces (950 page, 900/800 cards, 700/600 inputs & hovers)
//   *-200/300  -> darker Google accent shades with sufficient contrast on white
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        white: '#202124',
        ink: { 950: '#f8f9fa', 900: '#ffffff', 800: '#ffffff', 700: '#f1f3f4', 600: '#e8eaed' },
        slate: { 100: '#202124', 200: '#202124', 300: '#3c4043', 400: '#5f6368', 500: '#80868b', 600: '#9aa0a6' },
        sky: { 200: '#1967d2', 300: '#1967d2', 400: '#1a73e8', 500: '#1a73e8' },
        indigo: { 300: '#3367d6', 400: '#3367d6' },
        emerald: { 300: '#137333' },
        amber: { 200: '#b06000', 300: '#b06000' },
        red: { 300: '#c5221f' },
        violet: { 300: '#7627bb' },
        purple: { 300: '#7627bb' }
      },
      boxShadow: { card: '0 1px 2px rgba(60,64,67,.3), 0 1px 3px 1px rgba(60,64,67,.15)' }
    }
  },
  plugins: []
}
