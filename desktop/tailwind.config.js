/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/renderer/**/*.{js,ts,jsx,tsx,html}'],
  theme: {
    extend: {
      colors: {
        branch: {
          master: '#06b6d4',
          dev: '#d946ef',
          release: '#f59e0b',
          feature: '#10b981',
          hotfix: '#ef4444',
        }
      }
    }
  },
  plugins: []
}
