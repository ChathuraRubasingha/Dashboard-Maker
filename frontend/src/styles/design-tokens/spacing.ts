/**
 * Spacing Design Tokens
 *
 * Base unit: 4px
 * Uses Tailwind's default spacing scale
 */

export const spacing = {
  // Base scale (matches Tailwind)
  px: '1px',
  0: '0',
  0.5: '0.125rem',  // 2px
  1: '0.25rem',     // 4px
  1.5: '0.375rem',  // 6px
  2: '0.5rem',      // 8px
  2.5: '0.625rem',  // 10px
  3: '0.75rem',     // 12px
  3.5: '0.875rem',  // 14px
  4: '1rem',        // 16px
  5: '1.25rem',     // 20px
  6: '1.5rem',      // 24px
  7: '1.75rem',     // 28px
  8: '2rem',        // 32px
  9: '2.25rem',     // 36px
  10: '2.5rem',     // 40px
  11: '2.75rem',    // 44px
  12: '3rem',       // 48px
  14: '3.5rem',     // 56px
  16: '4rem',       // 64px
  20: '5rem',       // 80px
  24: '6rem',       // 96px
  28: '7rem',       // 112px
  32: '8rem',       // 128px
} as const

// Component-specific spacing presets
export const componentSpacing = {
  // Padding presets
  padding: {
    xs: 'p-2',      // 8px
    sm: 'p-3',      // 12px
    md: 'p-4',      // 16px
    lg: 'p-5',      // 20px
    xl: 'p-6',      // 24px
  },

  // Internal component padding (x, y)
  paddingX: {
    xs: 'px-2',
    sm: 'px-3',
    md: 'px-4',
    lg: 'px-5',
    xl: 'px-6',
  },

  paddingY: {
    xs: 'py-1.5',
    sm: 'py-2',
    md: 'py-2.5',
    lg: 'py-3',
    xl: 'py-4',
  },

  // Gap between items
  gap: {
    xs: 'gap-1',    // 4px
    sm: 'gap-2',    // 8px
    md: 'gap-3',    // 12px
    lg: 'gap-4',    // 16px
    xl: 'gap-6',    // 24px
  },

  // Section spacing
  section: {
    xs: 'space-y-4',
    sm: 'space-y-6',
    md: 'space-y-8',
    lg: 'space-y-12',
    xl: 'space-y-16',
  },
} as const

// Layout spacing
export const layoutSpacing = {
  // Page layout
  page: {
    maxWidth: 'max-w-7xl',        // 1280px
    paddingX: 'px-4 sm:px-6',     // Responsive horizontal padding
    paddingY: 'py-6 sm:py-8',     // Responsive vertical padding
  },

  // Sidebar
  sidebar: {
    width: 'w-64',                // 256px
    collapsedWidth: 'w-16',       // 64px
    padding: 'p-4',
  },

  // Header
  header: {
    height: 'h-14',               // 56px
    padding: 'px-4',
  },

  // Content areas
  content: {
    maxWidth: 'max-w-5xl',        // 1024px
    padding: 'p-6',
  },

  // Modal sizes
  modal: {
    sm: 'max-w-md',               // 448px
    md: 'max-w-lg',               // 512px
    lg: 'max-w-2xl',              // 672px
    xl: 'max-w-4xl',              // 896px
    full: 'max-w-full',
  },
} as const

export type SpacingSize = keyof typeof componentSpacing.padding
