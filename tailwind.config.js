/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        bg: 'var(--color-bg)',
        surface: 'var(--color-surface)',
        'surface-alt': 'var(--color-surface-alt)',
        line: 'var(--color-line)',
        fg: 'var(--color-fg)',
        'fg-muted': 'var(--color-fg-muted)',
        primary: 'var(--color-primary)',
        'primary-pressed': 'var(--color-primary-pressed)',
        'on-primary': 'var(--color-on-primary)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
      },
      borderRadius: {
        card: '12px',
        control: '10px',
        thumb: '8px',
      },
    },
  },
  plugins: [],
};
