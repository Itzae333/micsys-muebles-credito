import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'],
        titulo: ['"Sora Variable"', 'Sora', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Marca Abonix (ver Branding/abonix-colores.css)
        brand: { 50: '#E3F2EF', 100: '#C8E6E1', 200: '#9FD2CA', 500: '#14958A', 600: '#0F766E', 700: '#0C5F58', 800: '#0A4A45', 900: '#0F2A2E' },
        acento: '#FBBF24',
        tinta: '#0F2A2E',
        fondo: '#F6F8F7',
        borde: '#DCE5E3',
        status: { paid: '#065F46', pending: '#92400E', overdue: '#B42318' },
      },
    },
  },
  plugins: [],
};

export default config;
