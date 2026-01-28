/**
 * Typography Design Tokens
 *
 * Font Family: Inter (primary), JetBrains Mono (code)
 * Scale: Based on 16px base with modular scale
 */

export const typography = {
  fontFamily: {
    sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
    mono: ['JetBrains Mono', 'Fira Code', 'SF Mono', 'Consolas', 'monospace'],
  },

  fontSize: {
    xs: '0.75rem',     // 12px
    sm: '0.875rem',    // 14px
    base: '1rem',      // 16px
    lg: '1.125rem',    // 18px
    xl: '1.25rem',     // 20px
    '2xl': '1.5rem',   // 24px
    '3xl': '1.875rem', // 30px
    '4xl': '2.25rem',  // 36px
    '5xl': '3rem',     // 48px
  },

  lineHeight: {
    none: '1',
    tight: '1.25',
    snug: '1.375',
    normal: '1.5',
    relaxed: '1.625',
    loose: '2',
  },

  fontWeight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },

  letterSpacing: {
    tighter: '-0.05em',
    tight: '-0.025em',
    normal: '0',
    wide: '0.025em',
    wider: '0.05em',
  },
} as const

// Preset text styles as Tailwind classes
export const textStyles = {
  // Headings
  h1: 'text-3xl font-bold text-slate-900 tracking-tight',
  h2: 'text-2xl font-semibold text-slate-900',
  h3: 'text-xl font-semibold text-slate-900',
  h4: 'text-lg font-semibold text-slate-900',
  h5: 'text-base font-semibold text-slate-900',
  h6: 'text-sm font-semibold text-slate-900',

  // Body text
  body: 'text-base text-slate-700 leading-relaxed',
  bodySmall: 'text-sm text-slate-600 leading-relaxed',
  bodyLarge: 'text-lg text-slate-700 leading-relaxed',

  // UI text
  label: 'text-sm font-medium text-slate-700',
  labelSmall: 'text-xs font-medium text-slate-600',
  caption: 'text-xs text-slate-500',
  helper: 'text-xs text-slate-500',
  error: 'text-xs text-red-600',

  // Special
  lead: 'text-xl text-slate-600 leading-relaxed',
  quote: 'text-lg italic text-slate-600',
  code: 'font-mono text-sm bg-slate-100 px-1.5 py-0.5 rounded',
  link: 'text-teal-600 hover:text-teal-700 underline-offset-2 hover:underline',

  // Numbers & Stats
  stat: 'text-3xl font-bold text-slate-900 tabular-nums',
  statSmall: 'text-2xl font-bold text-slate-900 tabular-nums',
  statLabel: 'text-xs font-medium text-slate-500 uppercase tracking-wide',
} as const

export type TextStyle = keyof typeof textStyles
