/**
 * Border Design Tokens
 *
 * Border radius, width, and style presets
 */

export const borders = {
  // Border radius scale
  radius: {
    none: 'rounded-none',
    sm: 'rounded-sm',       // 2px
    md: 'rounded-md',       // 6px
    lg: 'rounded-lg',       // 8px
    xl: 'rounded-xl',       // 12px
    '2xl': 'rounded-2xl',   // 16px
    '3xl': 'rounded-3xl',   // 24px
    full: 'rounded-full',
  },

  // Border width
  width: {
    0: 'border-0',
    1: 'border',
    2: 'border-2',
    4: 'border-4',
  },

  // Border colors
  color: {
    default: 'border-slate-200',
    light: 'border-slate-100',
    dark: 'border-slate-300',
    primary: 'border-teal-500',
    primaryLight: 'border-teal-200',
    error: 'border-red-500',
    success: 'border-emerald-500',
    transparent: 'border-transparent',
  },

  // Border styles
  style: {
    solid: 'border-solid',
    dashed: 'border-dashed',
    dotted: 'border-dotted',
    none: 'border-none',
  },
} as const

// Component-specific border presets
export const borderPresets = {
  // Cards
  card: {
    default: 'border border-slate-200 rounded-xl',
    hover: 'border border-teal-300 rounded-xl',
    selected: 'border-2 border-teal-500 rounded-xl',
    subtle: 'border border-slate-100 rounded-xl',
  },

  // Buttons
  button: {
    default: 'rounded-lg',
    pill: 'rounded-full',
    square: 'rounded-md',
  },

  // Inputs
  input: {
    default: 'border border-slate-300 rounded-lg',
    focus: 'border-teal-500 rounded-lg',
    error: 'border-red-500 rounded-lg',
    success: 'border-emerald-500 rounded-lg',
  },

  // Badges
  badge: {
    default: 'rounded-full',
    square: 'rounded-md',
  },

  // Modals
  modal: {
    default: 'rounded-2xl',
  },

  // Avatars
  avatar: {
    default: 'rounded-full',
    square: 'rounded-lg',
  },

  // Dividers
  divider: {
    horizontal: 'border-t border-slate-200',
    vertical: 'border-l border-slate-200',
  },
} as const

// Focus ring presets
export const focusRing = {
  default: 'focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:ring-offset-2',
  primary: 'focus:outline-none focus:ring-2 focus:ring-teal-500/20',
  error: 'focus:outline-none focus:ring-2 focus:ring-red-500/20',
  none: 'focus:outline-none focus:ring-0',
} as const

export type BorderRadius = keyof typeof borders.radius
export type BorderWidth = keyof typeof borders.width
