/**
 * Default Theme Configuration
 *
 * Light theme with teal/mint as primary color
 */

import { colors } from '../design-tokens/colors'

export const defaultTheme = {
  name: 'default',
  mode: 'light',

  // Color assignments
  colors: {
    // Brand colors
    primary: colors.primary,
    secondary: colors.secondary,

    // Background colors
    background: {
      page: colors.neutral[50],
      surface: colors.neutral[0],
      elevated: colors.neutral[0],
      muted: colors.neutral[100],
    },

    // Text colors
    text: {
      primary: colors.neutral[900],
      secondary: colors.neutral[600],
      muted: colors.neutral[500],
      disabled: colors.neutral[400],
      inverse: colors.neutral[0],
    },

    // Border colors
    border: {
      default: colors.neutral[200],
      light: colors.neutral[100],
      dark: colors.neutral[300],
      focus: colors.primary[500],
    },

    // Semantic colors
    success: colors.success,
    warning: colors.warning,
    error: colors.error,
    info: colors.info,
  },

  // Component-level theming
  components: {
    // Sidebar
    sidebar: {
      bg: 'bg-white',
      border: 'border-slate-200',
      itemHover: 'hover:bg-slate-100',
      itemActive: 'bg-teal-50 text-teal-700 border-teal-500',
    },

    // Header
    header: {
      bg: 'bg-white',
      border: 'border-slate-200',
    },

    // Cards
    card: {
      bg: 'bg-white',
      border: 'border-slate-200',
      hoverBorder: 'hover:border-teal-300',
    },

    // Buttons
    button: {
      primary: {
        bg: 'bg-gradient-to-r from-teal-500 to-emerald-500',
        bgHover: 'hover:from-teal-600 hover:to-emerald-600',
        text: 'text-white',
        shadow: 'shadow-lg shadow-teal-500/25',
      },
      secondary: {
        bg: 'bg-white',
        bgHover: 'hover:bg-slate-50',
        text: 'text-slate-700',
        border: 'border-slate-300',
      },
      ghost: {
        bg: 'bg-transparent',
        bgHover: 'hover:bg-slate-100',
        text: 'text-slate-600',
      },
    },

    // Inputs
    input: {
      bg: 'bg-white',
      border: 'border-slate-300',
      focusBorder: 'focus:border-teal-500',
      focusRing: 'focus:ring-teal-500/20',
      placeholder: 'placeholder:text-slate-400',
    },

    // Modals
    modal: {
      backdrop: 'bg-slate-900/60',
      bg: 'bg-white',
      border: 'border-slate-200',
    },

    // Tables
    table: {
      headerBg: 'bg-slate-50',
      rowHover: 'hover:bg-slate-50',
      border: 'border-slate-200',
    },

    // Badges
    badge: {
      default: 'bg-slate-100 text-slate-700',
      primary: 'bg-teal-100 text-teal-700',
      success: 'bg-emerald-100 text-emerald-700',
      warning: 'bg-amber-100 text-amber-700',
      error: 'bg-red-100 text-red-700',
    },
  },

  // Page-level theming (hero sections)
  pages: {
    dashboards: {
      heroBg: 'bg-gradient-to-br from-white via-teal-50/40 to-emerald-50/30',
      iconBg: 'bg-gradient-to-br from-teal-400 to-emerald-400',
      statIcon: 'bg-teal-100 text-teal-600',
    },
    visualizations: {
      heroBg: 'bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/30',
      iconBg: 'bg-gradient-to-br from-emerald-400 to-teal-400',
      statIcon: 'bg-emerald-100 text-emerald-600',
    },
    reports: {
      heroBg: 'bg-gradient-to-br from-white via-violet-50/40 to-purple-50/30',
      iconBg: 'bg-gradient-to-br from-violet-400 to-purple-400',
      statIcon: 'bg-violet-100 text-violet-600',
    },
    queryBuilder: {
      heroBg: 'bg-gradient-to-br from-white via-amber-50/40 to-orange-50/30',
      iconBg: 'bg-gradient-to-br from-amber-400 to-orange-400',
      statIcon: 'bg-amber-100 text-amber-600',
    },
    letters: {
      heroBg: 'bg-gradient-to-br from-white via-pink-50/40 to-rose-50/30',
      iconBg: 'bg-gradient-to-br from-pink-400 to-rose-400',
      statIcon: 'bg-pink-100 text-pink-600',
    },
    databases: {
      heroBg: 'bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/30',
      iconBg: 'bg-gradient-to-br from-indigo-400 to-violet-400',
      statIcon: 'bg-indigo-100 text-indigo-600',
    },
    excel: {
      heroBg: 'bg-gradient-to-br from-white via-green-50/40 to-emerald-50/30',
      iconBg: 'bg-gradient-to-br from-green-400 to-emerald-400',
      statIcon: 'bg-green-100 text-green-600',
    },
  },
} as const

export type Theme = typeof defaultTheme
export type ThemePage = keyof typeof defaultTheme.pages
