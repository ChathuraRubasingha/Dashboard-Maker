/**
 * Animation Design Tokens
 *
 * Transitions, animations, and timing functions
 */

export const animations = {
  // Transition durations
  duration: {
    instant: 'duration-0',
    fast: 'duration-150',
    default: 'duration-200',
    slow: 'duration-300',
    slower: 'duration-500',
  },

  // Timing functions
  easing: {
    default: 'ease-out',
    linear: 'ease-linear',
    in: 'ease-in',
    out: 'ease-out',
    inOut: 'ease-in-out',
  },

  // Common transitions
  transition: {
    none: 'transition-none',
    all: 'transition-all',
    default: 'transition',
    colors: 'transition-colors',
    opacity: 'transition-opacity',
    shadow: 'transition-shadow',
    transform: 'transition-transform',
  },
} as const

// Pre-built transition combinations
export const transitionPresets = {
  // General purpose
  default: 'transition-all duration-200 ease-out',
  fast: 'transition-all duration-150 ease-out',
  slow: 'transition-all duration-300 ease-out',

  // Specific transitions
  colors: 'transition-colors duration-200 ease-out',
  opacity: 'transition-opacity duration-200 ease-out',
  transform: 'transition-transform duration-200 ease-out',
  shadow: 'transition-shadow duration-200 ease-out',

  // Combined
  interactive: 'transition-all duration-200 ease-out', // For buttons, cards, etc.
  expand: 'transition-all duration-300 ease-out',      // For expanding/collapsing
  fade: 'transition-opacity duration-200 ease-in-out', // For fade in/out
  slide: 'transition-transform duration-300 ease-out', // For sliding panels
} as const

// Hover/active state transforms
export const transforms = {
  // Scale transforms
  scaleUp: 'hover:scale-105',
  scaleUpSm: 'hover:scale-[1.02]',
  scaleDown: 'active:scale-95',
  scaleDownSm: 'active:scale-[0.98]',

  // Translate transforms
  translateUp: 'hover:-translate-y-1',
  translateUpSm: 'hover:-translate-y-0.5',

  // Rotate
  rotate: 'hover:rotate-3',
  rotateSm: 'hover:rotate-1',
} as const

// Animation keyframes (for custom CSS)
export const keyframes = {
  fadeIn: {
    from: { opacity: '0' },
    to: { opacity: '1' },
  },
  fadeOut: {
    from: { opacity: '1' },
    to: { opacity: '0' },
  },
  slideInRight: {
    from: { transform: 'translateX(100%)' },
    to: { transform: 'translateX(0)' },
  },
  slideInLeft: {
    from: { transform: 'translateX(-100%)' },
    to: { transform: 'translateX(0)' },
  },
  slideInUp: {
    from: { transform: 'translateY(100%)' },
    to: { transform: 'translateY(0)' },
  },
  slideInDown: {
    from: { transform: 'translateY(-100%)' },
    to: { transform: 'translateY(0)' },
  },
  pulse: {
    '0%, 100%': { opacity: '1' },
    '50%': { opacity: '0.5' },
  },
  spin: {
    from: { transform: 'rotate(0deg)' },
    to: { transform: 'rotate(360deg)' },
  },
  bounce: {
    '0%, 100%': { transform: 'translateY(-25%)', animationTimingFunction: 'cubic-bezier(0.8, 0, 1, 1)' },
    '50%': { transform: 'translateY(0)', animationTimingFunction: 'cubic-bezier(0, 0, 0.2, 1)' },
  },
} as const

// Tailwind animation classes
export const animationClasses = {
  spin: 'animate-spin',
  ping: 'animate-ping',
  pulse: 'animate-pulse',
  bounce: 'animate-bounce',
} as const

export type TransitionDuration = keyof typeof animations.duration
export type TransitionPreset = keyof typeof transitionPresets
