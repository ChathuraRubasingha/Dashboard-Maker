/**
 * ListPageLayout Component
 *
 * A consistent layout template for all list pages in the application.
 * Provides unified hero section, stats row, toolbar, and content area.
 */

import React from 'react'
import clsx from 'clsx'
import { type ThemePage } from '../../../styles/themes'

// Theme configurations - Vibrant gradients
const themeConfig: Record<ThemePage, {
  heroBg: string
  iconBg: string
  buttonBg: string
  buttonShadow: string
  statIconBg: string
  textPrimary: string
  textSecondary: string
}> = {
  dashboards: {
    heroBg: 'bg-gradient-to-br from-teal-500 via-teal-600 to-emerald-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-teal-50',
    buttonShadow: 'shadow-lg shadow-teal-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-teal-100',
  },
  visualizations: {
    heroBg: 'bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-emerald-50',
    buttonShadow: 'shadow-lg shadow-emerald-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-emerald-100',
  },
  reports: {
    heroBg: 'bg-gradient-to-br from-violet-500 via-violet-600 to-purple-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-violet-50',
    buttonShadow: 'shadow-lg shadow-violet-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-violet-100',
  },
  queryBuilder: {
    heroBg: 'bg-gradient-to-br from-amber-500 via-amber-600 to-orange-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-amber-50',
    buttonShadow: 'shadow-lg shadow-amber-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-amber-100',
  },
  letters: {
    heroBg: 'bg-gradient-to-br from-pink-500 via-pink-600 to-rose-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-pink-50',
    buttonShadow: 'shadow-lg shadow-pink-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-pink-100',
  },
  databases: {
    heroBg: 'bg-gradient-to-br from-indigo-500 via-indigo-600 to-violet-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-indigo-50',
    buttonShadow: 'shadow-lg shadow-indigo-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-indigo-100',
  },
  excel: {
    heroBg: 'bg-gradient-to-br from-green-500 via-green-600 to-emerald-600',
    iconBg: 'bg-white/20 backdrop-blur-sm',
    buttonBg: 'bg-white hover:bg-green-50',
    buttonShadow: 'shadow-lg shadow-green-900/25',
    statIconBg: 'bg-white/20',
    textPrimary: 'text-white',
    textSecondary: 'text-green-100',
  },
}

// Button text colors for each theme
const buttonTextColors: Record<ThemePage, string> = {
  dashboards: 'text-teal-600',
  visualizations: 'text-emerald-600',
  reports: 'text-violet-600',
  queryBuilder: 'text-amber-600',
  letters: 'text-pink-600',
  databases: 'text-indigo-600',
  excel: 'text-green-600',
}

// Stat item type
export interface StatItem {
  label: string
  value: number | string
  icon: React.ReactNode
  color?: 'teal' | 'emerald' | 'violet' | 'amber' | 'pink' | 'indigo' | 'green' | 'rose' | 'blue'
}

// Props
export interface ListPageLayoutProps {
  // Page identity
  theme: ThemePage
  title: string
  description: string
  icon: React.ReactNode

  // Actions - simple button
  primaryAction?: {
    label: string
    icon?: React.ReactNode
    onClick: () => void
  }

  // Actions - custom content (overrides primaryAction if provided)
  primaryActionContent?: React.ReactNode

  // Stats
  stats?: StatItem[]

  // Toolbar
  toolbar?: React.ReactNode

  // Content
  children: React.ReactNode

  // Optional class
  className?: string
}

/**
 * ListPageLayout - Unified list page template
 */
export function ListPageLayout({
  theme,
  title,
  description,
  icon,
  primaryAction,
  primaryActionContent,
  stats,
  toolbar,
  children,
  className,
}: ListPageLayoutProps) {
  const config = themeConfig[theme]

  return (
    <div className={clsx('min-h-screen bg-slate-50 overflow-x-hidden', className)}>
      {/* Hero Section - Fixed Height */}
      <div className={clsx('relative h-[280px]', config.heroBg)}>
        {/* Grid pattern overlay */}
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAiIGhlaWdodD0iNDAiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+PGRlZnM+PHBhdHRlcm4gaWQ9ImdyaWQiIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSI+PHBhdGggZD0iTSAwIDEwIEwgNDAgMTAgTSAxMCAwIEwgMTAgNDAgTSAwIDIwIEwgNDAgMjAgTSAyMCAwIEwgMjAgNDAgTSAwIDMwIEwgNDAgMzAgTSAzMCAwIEwgMzAgNDAiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwwLjA1KSIgc3Ryb2tlLXdpZHRoPSIxIi8+PC9wYXR0ZXJuPjwvZGVmcz48cmVjdCB3aWR0aD0iMTAwJSIgaGVpZ2h0PSIxMDAlIiBmaWxsPSJ1cmwoI2dyaWQpIi8+PC9zdmc+')] opacity-50" />

        <div className="relative h-full flex flex-col justify-center px-8">
          {/* Header row */}
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-4 mb-3">
                <div className={clsx('p-3 rounded-2xl', config.iconBg)}>
                  <span className={clsx('w-7 h-7 flex items-center justify-center', config.textPrimary)}>{icon}</span>
                </div>
                <h1 className={clsx('text-3xl font-bold', config.textPrimary)}>{title}</h1>
              </div>
              <p className={clsx('text-lg max-w-xl', config.textSecondary)}>{description}</p>
            </div>

            {/* Custom action content or default button */}
            {primaryActionContent ? (
              primaryActionContent
            ) : primaryAction ? (
              <button
                onClick={primaryAction.onClick}
                className={clsx(
                  'flex items-center gap-2.5 px-6 py-3',
                  'font-semibold rounded-xl',
                  'transition-all duration-200 hover:scale-[1.02]',
                  config.buttonBg,
                  config.buttonShadow,
                  buttonTextColors[theme]
                )}
              >
                {primaryAction.icon}
                {primaryAction.label}
              </button>
            ) : null}
          </div>

          {/* Stats row */}
          {stats && stats.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div className={clsx('p-2 rounded-lg', config.statIconBg)}>
                      <span className={clsx('w-4 h-4 flex items-center justify-center', config.textPrimary)}>{stat.icon}</span>
                    </div>
                    <div>
                      <p className={clsx('text-2xl font-bold', config.textPrimary)}>{stat.value}</p>
                      <p className={clsx('text-xs', config.textSecondary)}>{stat.label}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Main Content - No side margins */}
      <div className="px-8 py-6">
        {/* Toolbar */}
        {toolbar && (
          <div className="mb-6">
            {toolbar}
          </div>
        )}

        {/* Content */}
        {children}
      </div>
    </div>
  )
}

export default ListPageLayout
