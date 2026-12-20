/** @type {import('tailwindcss').Config} */
// NativeWind v4 runs on Tailwind CSS v3, so custom colors are registered here.
// Apps without this file render the semantic utility classes with no styling.
module.exports = {
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: '#090B0A',
        secondary: '#0E110F',
        card: '#101310',
        surface: '#141916',
        foreground: '#F0F5F1',
        muted: '#94A3B8',
        profit: '#10B981',
        loss: '#EF4444',
        accent: '#10B981',
        warning: '#F59E0B',
        border: '#1E2420',
      },
    },
  },
  plugins: [],
};
