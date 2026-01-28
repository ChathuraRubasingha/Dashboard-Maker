/**
 * Shadow Design Tokens
 *
 * Elevation system for depth and hierarchy
 */

export const shadows = {
  // Base shadows (matches Tailwind)
  none: 'shadow-none',
  xs: 'shadow-xs',
  sm: 'shadow-sm',
  md: 'shadow-md',
  lg: 'shadow-lg',
  xl: 'shadow-xl',
  '2xl': 'shadow-2xl',

  // Inner shadow
  inner: 'shadow-inner',
} as const

// Component-specific shadow presets
export const shadowPresets = {
  // Cards
  card: {
    default: 'shadow-sm',
    hover: 'shadow-lg',
    elevated: 'shadow-md',
    floating: 'shadow-xl',
  },

  // Buttons
  button: {
    default: 'shadow-sm',
    hover: 'shadow-md',
    primary: 'shadow-lg shadow-teal-500/25',
    primaryHover: 'shadow-xl shadow-teal-500/30',
  },

  // Dropdowns & Menus
  dropdown: {
    default: 'shadow-lg',
    elevated: 'shadow-xl',
  },

  // Modals
  modal: {
    default: 'shadow-2xl',
    backdrop: 'shadow-none',
  },

  // Input focus
  input: {
    focus: 'shadow-sm',
  },

  // Colored shadows for feature areas
  colored: {
    teal: 'shadow-lg shadow-teal-500/20',
    emerald: 'shadow-lg shadow-emerald-500/20',
    violet: 'shadow-lg shadow-violet-500/20',
    amber: 'shadow-lg shadow-amber-500/20',
    pink: 'shadow-lg shadow-pink-500/20',
    indigo: 'shadow-lg shadow-indigo-500/20',
  },
} as const

// Transition presets for shadow changes
export const shadowTransitions = {
  default: 'transition-shadow duration-200',
  slow: 'transition-shadow duration-300',
  fast: 'transition-shadow duration-150',
} as const

export type ShadowSize = keyof typeof shadows
export type ColoredShadow = keyof typeof shadowPresets.colored
