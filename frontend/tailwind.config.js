/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        navy: {
          900: '#0F172A',
          800: '#1E293B',
          700: '#1E3A8A',
        },
        royal: {
          600: '#2563EB',
          700: '#1D4ED8',
          50: '#EFF6FF',
        },
      },
    },
  },
  plugins: [],
};
