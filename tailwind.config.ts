import type { Config } from 'tailwindcss'
import typography from '@tailwindcss/typography'

const token = (name: string) => `rgb(var(--${name}) / <alpha-value>)`
const ink = (name: string) => `rgb(var(--${name}))`

const config: Config = {
  darkMode: 'class',
  future: { hoverOnlyWhenSupported: true },
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        // Touch devices get 44px targets regardless of width.
        coarse: { raw: '(pointer: coarse)' },
      },
      fontFamily: {
        sans: ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'Consolas', 'monospace'],
      },
      colors: {
        frame: token('frame'),
        surface: token('surface'),
        raised: token('raised'),
        line: { DEFAULT: token('line'), strong: token('line-strong') },
        ink: {
          DEFAULT: token('ink'),
          muted: token('ink-muted'),
          faint: token('ink-faint'),
        },
        accent: {
          DEFAULT: token('accent'),
          hover: token('accent-hover'),
          ink: token('accent-ink'),
        },
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
      },
      borderRadius: {
        md: '6px',
        lg: '8px',
        xl: '12px',
      },
      boxShadow: {
        overlay: 'var(--shadow-overlay)',
      },
      transitionDuration: {
        DEFAULT: '140ms',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' } },
        'rise-in': { from: { opacity: '0', transform: 'translateY(6px)' } },
        'slide-in': { from: { transform: 'translateX(-100%)' } },
      },
      animation: {
        'fade-in': 'fade-in 140ms ease-out',
        'rise-in': 'rise-in 160ms ease-out',
        'slide-in': 'slide-in 180ms ease-out',
      },
      typography: {
        DEFAULT: {
          css: {
            '--tw-prose-body': ink('ink'),
            '--tw-prose-headings': ink('ink'),
            '--tw-prose-lead': ink('ink-muted'),
            '--tw-prose-links': ink('accent-ink'),
            '--tw-prose-bold': ink('ink'),
            '--tw-prose-counters': ink('ink-faint'),
            '--tw-prose-bullets': ink('ink-faint'),
            '--tw-prose-hr': ink('line'),
            '--tw-prose-quotes': ink('ink-muted'),
            '--tw-prose-quote-borders': ink('line-strong'),
            '--tw-prose-captions': ink('ink-muted'),
            '--tw-prose-code': ink('ink'),
            '--tw-prose-pre-code': ink('ink'),
            '--tw-prose-pre-bg': ink('raised'),
            '--tw-prose-th-borders': ink('line-strong'),
            '--tw-prose-td-borders': ink('line'),
            'code::before': { content: 'none' },
            'code::after': { content: 'none' },
            ':not(pre) > code': {
              backgroundColor: ink('raised'),
              border: `1px solid ${ink('line')}`,
              borderRadius: '4px',
              padding: '0.1em 0.35em',
              fontWeight: '450',
            },
            pre: { border: `1px solid ${ink('line')}` },
          },
        },
        sm: {
          css: {
            h1: { fontSize: '24px', lineHeight: '32px', fontWeight: '600' },
            h2: { fontSize: '20px', lineHeight: '28px', fontWeight: '600' },
            h3: { fontSize: '16px', lineHeight: '24px', fontWeight: '600' },
            code: { fontSize: '13px' },
            pre: { fontSize: '13px', lineHeight: '20px' },
            table: { fontSize: '14px', lineHeight: '20px' },
          },
        },
      },
    },
  },
  plugins: [typography],
}

export default config
