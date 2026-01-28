/**
 * Theme Provider
 *
 * Provides theme context to the application
 */

import React, { createContext, useContext, useState, useCallback, useMemo } from 'react'
import { defaultTheme, type Theme, type ThemePage } from '../../styles/themes'

// Theme context type
interface ThemeContextType {
  theme: Theme
  currentPage: ThemePage | null
  setCurrentPage: (page: ThemePage | null) => void
  getPageTheme: (page: ThemePage) => Theme['pages'][ThemePage]
}

// Create context
const ThemeContext = createContext<ThemeContextType | null>(null)

// Provider props
interface ThemeProviderProps {
  children: React.ReactNode
  initialTheme?: Theme
}

/**
 * Theme Provider Component
 */
export function ThemeProvider({ children, initialTheme = defaultTheme }: ThemeProviderProps) {
  const [theme] = useState<Theme>(initialTheme)
  const [currentPage, setCurrentPage] = useState<ThemePage | null>(null)

  const getPageTheme = useCallback(
    (page: ThemePage) => {
      return theme.pages[page]
    },
    [theme]
  )

  const value = useMemo(
    () => ({
      theme,
      currentPage,
      setCurrentPage,
      getPageTheme,
    }),
    [theme, currentPage, getPageTheme]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

/**
 * Hook to access theme context
 */
export function useTheme() {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}

/**
 * Hook to get current page theme
 */
export function usePageTheme(page: ThemePage) {
  const { getPageTheme } = useTheme()
  return getPageTheme(page)
}

export default ThemeProvider
