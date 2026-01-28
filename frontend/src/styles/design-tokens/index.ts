/**
 * Design Tokens Index
 *
 * Central export for all design tokens
 */

export * from './colors'
export * from './typography'
export * from './spacing'
export * from './shadows'
export * from './borders'
export * from './animations'

// Re-export commonly used items for convenience
export { colors, colorClasses } from './colors'
export { typography, textStyles } from './typography'
export { spacing, componentSpacing, layoutSpacing } from './spacing'
export { shadows, shadowPresets } from './shadows'
export { borders, borderPresets, focusRing } from './borders'
export { animations, transitionPresets, transforms } from './animations'
