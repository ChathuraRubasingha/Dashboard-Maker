/**
 * Themes Index
 *
 * Export all available themes
 */

export * from './default'

import { defaultTheme } from './default'

export const themes = {
  default: defaultTheme,
  // Future: dark theme
  // dark: darkTheme,
} as const

export type ThemeName = keyof typeof themes
