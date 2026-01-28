/**
 * PageHeader Component
 *
 * A consistent page header/hero section component
 */

import React from 'react'
import clsx from 'clsx'
import { type ThemePage } from '../../../styles/themes'

export interface PageHeaderProps {
  title: string
  description?: string
  icon?: React.ReactNode
  action?: React.ReactNode
  stats?: StatItem[]
  theme?: ThemePage
  className?: string
  children?: React.ReactNode
}

export interface StatItem {
  label: string
  value: number | string
  icon?: React.ReactNode
  color?: 'teal' | 'emerald' | 'violet' | 'amber' | 'pink' | 'indigo' | 'green'
}

// Theme backgrounds
const themeBackgrounds: Record<ThemePage, string> = {
  dashboards: 'bg-gradient-to-br from-white via-teal-50/40 to-emerald-50/30',
  visualizations: 'bg-gradient-to-br from-white via-emerald-50/40 to-teal-50/30',
  reports: 'bg-gradient-to-br from-white via-violet-50/40 to-purple-50/30',
  queryBuilder: 'bg-gradient-to-br from-white via-amber-50/40 to-orange-50/30',
  letters: 'bg-gradient-to-br from-white via-pink-50/40 to-rose-50/30',
  databases: 'bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/30',
  excel: 'bg-gradient-to-br from-white via-green-50/40 to-emerald-50/30',
}

// Theme icon backgrounds
const themeIconBg: Record<ThemePage, string> = {
  dashboards: 'bg-gradient-to-br from-teal-400 to-emerald-400 shadow-teal-500/20',
  visualizations: 'bg-gradient-to-br from-emerald-400 to-teal-400 shadow-emerald-500/20',
  reports: 'bg-gradient-to-br from-violet-400 to-purple-400 shadow-violet-500/20',
  queryBuilder: 'bg-gradient-to-br from-amber-400 to-orange-400 shadow-amber-500/20',
  letters: 'bg-gradient-to-br from-pink-400 to-rose-400 shadow-pink-500/20',
  databases: 'bg-gradient-to-br from-indigo-400 to-violet-400 shadow-indigo-500/20',
  excel: 'bg-gradient-to-br from-green-400 to-emerald-400 shadow-green-500/20',
}

// Theme blur effects
const themeBlurs: Record<ThemePage, { left: string; right: string }> = {
  dashboards: { left: 'bg-teal-300/15', right: 'bg-emerald-300/10' },
  visualizations: { left: 'bg-emerald-300/15', right: 'bg-teal-300/10' },
  reports: { left: 'bg-violet-300/15', right: 'bg-purple-300/10' },
  queryBuilder: { left: 'bg-amber-300/15', right: 'bg-orange-300/10' },
  letters: { left: 'bg-pink-300/15', right: 'bg-rose-300/10' },
  databases: { left: 'bg-indigo-300/15', right: 'bg-violet-300/10' },
  excel: { left: 'bg-green-300/15', right: 'bg-emerald-300/10' },
}

// Stat colors
const statColors: Record<StatItem['color'] & string, string> = {
  teal: 'bg-teal-100 text-teal-600',
  emerald: 'bg-emerald-100 text-emerald-600',
  violet: 'bg-violet-100 text-violet-600',
  amber: 'bg-amber-100 text-amber-600',
  pink: 'bg-pink-100 text-pink-600',
  indigo: 'bg-indigo-100 text-indigo-600',
  green: 'bg-green-100 text-green-600',
}

/**
 * PageHeader component
 */
export function PageHeader({
  title,
  description,
  icon,
  action,
  stats,
  theme = 'dashboards',
  className,
  children,
}: PageHeaderProps) {
  const blurs = themeBlurs[theme]

  return (
    <div
      className={clsx(
        'relative overflow-hidden border-b border-slate-200',
        themeBackgrounds[theme],
        className
      )}
    >
      {/* Background blur effects */}
      <div className="absolute inset-0">
        <div className={clsx('absolute top-0 left-1/4 w-96 h-96 rounded-full blur-3xl', blurs.left)} />
        <div className={clsx('absolute bottom-0 right-1/4 w-96 h-96 rounded-full blur-3xl', blurs.right)} />
      </div>

      <div className="relative max-w-7xl mx-auto px-6 py-12">
        {/* Header content */}
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3 mb-3">
              {icon && (
                <div className={clsx('p-2.5 rounded-xl shadow-lg', themeIconBg[theme])}>
                  <span className="w-6 h-6 text-white">{icon}</span>
                </div>
              )}
              <h1 className="text-3xl font-bold text-slate-900">{title}</h1>
            </div>
            {description && (
              <p className="text-slate-600 text-lg max-w-xl">{description}</p>
            )}
          </div>

          {action && <div className="flex-shrink-0">{action}</div>}
        </div>

        {/* Stats row */}
        {stats && stats.length > 0 && (
          <div className="grid grid-cols-4 gap-4 mt-8">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="bg-white/80 backdrop-blur-sm border border-slate-200 rounded-xl p-4 hover:bg-white hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-3">
                  {stat.icon && (
                    <div className={clsx('p-2 rounded-lg', statColors[stat.color || 'teal'])}>
                      <span className="w-5 h-5">{stat.icon}</span>
                    </div>
                  )}
                  <div>
                    <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
                    <p className="text-xs text-slate-500">{stat.label}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Additional children */}
        {children}
      </div>
    </div>
  )
}

export default PageHeader
