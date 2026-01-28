/**
 * Color Design Tokens
 *
 * Primary: Teal/Mint - Main brand color
 * Secondary: Emerald - Complementary accent
 * Neutral: Slate - Text, backgrounds, borders
 */

export const colors = {
  // Primary Brand - Teal/Mint
  primary: {
    50: '#f0fdfa',
    100: '#ccfbf1',
    200: '#99f6e4',
    300: '#5eead4',
    400: '#2dd4bf',
    500: '#14b8a6',
    600: '#0d9488',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
    950: '#042f2e',
  },

  // Secondary - Emerald
  secondary: {
    50: '#ecfdf5',
    100: '#d1fae5',
    200: '#a7f3d0',
    300: '#6ee7b7',
    400: '#34d399',
    500: '#10b981',
    600: '#059669',
    700: '#047857',
    800: '#065f46',
    900: '#064e3b',
    950: '#022c22',
  },

  // Neutral - Slate
  neutral: {
    0: '#ffffff',
    50: '#f8fafc',
    100: '#f1f5f9',
    200: '#e2e8f0',
    300: '#cbd5e1',
    400: '#94a3b8',
    500: '#64748b',
    600: '#475569',
    700: '#334155',
    800: '#1e293b',
    900: '#0f172a',
    950: '#020617',
  },

  // Semantic Colors
  success: {
    light: '#dcfce7',
    main: '#22c55e',
    dark: '#15803d',
  },
  warning: {
    light: '#fef3c7',
    main: '#f59e0b',
    dark: '#b45309',
  },
  error: {
    light: '#fee2e2',
    main: '#ef4444',
    dark: '#b91c1c',
  },
  info: {
    light: '#dbeafe',
    main: '#3b82f6',
    dark: '#1d4ed8',
  },

  // Feature-specific Colors
  features: {
    dashboards: {
      main: '#0d9488',
      light: '#ccfbf1',
      gradient: 'from-teal-500 to-emerald-500',
    },
    visualizations: {
      main: '#10b981',
      light: '#d1fae5',
      gradient: 'from-emerald-500 to-teal-500',
    },
    reports: {
      main: '#8b5cf6',
      light: '#ede9fe',
      gradient: 'from-violet-500 to-purple-500',
    },
    queryBuilder: {
      main: '#f59e0b',
      light: '#fef3c7',
      gradient: 'from-amber-500 to-orange-500',
    },
    letters: {
      main: '#ec4899',
      light: '#fce7f3',
      gradient: 'from-pink-500 to-rose-500',
    },
    databases: {
      main: '#6366f1',
      light: '#e0e7ff',
      gradient: 'from-indigo-500 to-violet-500',
    },
    excel: {
      main: '#22c55e',
      light: '#dcfce7',
      gradient: 'from-green-500 to-emerald-500',
    },
  },
} as const

// Tailwind class mappings for easy use
export const colorClasses = {
  primary: {
    bg: 'bg-teal-600',
    bgLight: 'bg-teal-50',
    bgHover: 'hover:bg-teal-700',
    text: 'text-teal-600',
    textLight: 'text-teal-400',
    border: 'border-teal-600',
    borderLight: 'border-teal-200',
    ring: 'ring-teal-500',
    focus: 'focus:ring-teal-500/20 focus:border-teal-500',
  },
  secondary: {
    bg: 'bg-emerald-600',
    bgLight: 'bg-emerald-50',
    bgHover: 'hover:bg-emerald-700',
    text: 'text-emerald-600',
    textLight: 'text-emerald-400',
    border: 'border-emerald-600',
    borderLight: 'border-emerald-200',
    ring: 'ring-emerald-500',
    focus: 'focus:ring-emerald-500/20 focus:border-emerald-500',
  },
  neutral: {
    bg: 'bg-slate-600',
    bgLight: 'bg-slate-50',
    bgHover: 'hover:bg-slate-700',
    text: 'text-slate-600',
    textLight: 'text-slate-400',
    border: 'border-slate-600',
    borderLight: 'border-slate-200',
    ring: 'ring-slate-500',
    focus: 'focus:ring-slate-500/20 focus:border-slate-500',
  },
} as const

export type ColorScale = typeof colors.primary
export type SemanticColor = typeof colors.success
export type FeatureColor = typeof colors.features.dashboards
