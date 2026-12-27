/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ivory: '#F7F1E8',
        champagne: '#B99A6A',
        champagneSoft: '#D6BE96',
        champagneDeep: '#8E7147',
        charcoal: '#45413D',
        charcoalMuted: '#6E675F',
        sagemint: '#D8E8DF',
        powderblue: '#DCE6F3',
        dustypeach: '#F0DCD4',
        lavender: '#E8DFF0',
        softbutter: '#F2E7C8',
        mutedrose: '#E7D9DD',
        champagnecream: '#E9E1D2',
        pearl: '#FAF6F0',
        /* Retained aliases mapped cleanly to Luxury Pastel tokens */
        gold: '#B99A6A',
        goldSoft: '#D6BE96',
        goldDeep: '#8E7147',
        ink: '#45413D',
        cream: '#45413D',
        deepred: '#B99A6A',
        deepredDark: '#E9E1D2',
        deepredDarker: '#F2E7C8',
      },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'serif'],
        body: ['"Space Grotesk Variable"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
