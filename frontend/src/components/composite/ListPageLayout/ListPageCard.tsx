/**
 * ListPageCard Component
 *
 * A consistent card component for list pages with grid and list view support.
 */

import React from 'react'
import clsx from 'clsx'
import { Link } from 'react-router-dom'
import { MoreVertical, Clock, Lock, Globe } from 'lucide-react'
import { type ViewMode } from './ListPageToolbar'

export interface ListPageCardProps {
  // Identity
  id: string | number
  href: string

  // Content
  title: string
  description?: string
  preview?: React.ReactNode
  icon?: React.ReactNode

  // Meta
  itemCount?: number
  itemLabel?: string
  updatedAt?: string | Date
  isPublic?: boolean
  isArchived?: boolean

  // Actions
  onMenuClick?: () => void
  isMenuOpen?: boolean
  menuContent?: React.ReactNode
  quickActions?: React.ReactNode

  // View
  viewMode: ViewMode

  // Theme
  accentColor?: 'teal' | 'emerald' | 'violet' | 'amber' | 'pink' | 'indigo' | 'green'

  className?: string
}

// Accent color classes
const accentClasses: Record<string, { hover: string; icon: string }> = {
  teal: { hover: 'hover:border-teal-300 hover:shadow-teal-500/10', icon: 'from-teal-400 to-emerald-400 shadow-teal-500/20' },
  emerald: { hover: 'hover:border-emerald-300 hover:shadow-emerald-500/10', icon: 'from-emerald-400 to-teal-400 shadow-emerald-500/20' },
  violet: { hover: 'hover:border-violet-300 hover:shadow-violet-500/10', icon: 'from-violet-400 to-purple-400 shadow-violet-500/20' },
  amber: { hover: 'hover:border-amber-300 hover:shadow-amber-500/10', icon: 'from-amber-400 to-orange-400 shadow-amber-500/20' },
  pink: { hover: 'hover:border-pink-300 hover:shadow-pink-500/10', icon: 'from-pink-400 to-rose-400 shadow-pink-500/20' },
  indigo: { hover: 'hover:border-indigo-300 hover:shadow-indigo-500/10', icon: 'from-indigo-400 to-violet-400 shadow-indigo-500/20' },
  green: { hover: 'hover:border-green-300 hover:shadow-green-500/10', icon: 'from-green-400 to-emerald-400 shadow-green-500/20' },
}

// Format date
function formatDate(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * ListPageCard - Unified card for list pages
 */
export function ListPageCard({
  id: _id,
  href,
  title,
  description,
  preview,
  icon,
  itemCount,
  itemLabel = 'items',
  updatedAt,
  isPublic = false,
  isArchived = false,
  onMenuClick,
  isMenuOpen = false,
  menuContent,
  quickActions,
  viewMode,
  accentColor = 'teal',
  className,
}: ListPageCardProps) {
  const accent = accentClasses[accentColor]

  // List view
  if (viewMode === 'list') {
    return (
      <div
        className={clsx(
          'group flex items-center gap-5 bg-white rounded-xl border border-slate-200 p-4',
          'hover:shadow-lg transition-all duration-200',
          accent.hover,
          isArchived && 'opacity-60',
          className
        )}
      >
        {/* Icon/Preview */}
        <Link
          to={href}
          className={clsx(
            'w-14 h-14 rounded-xl flex items-center justify-center shrink-0',
            'bg-gradient-to-br shadow-lg hover:scale-105 transition-transform',
            accent.icon
          )}
        >
          {icon || <span className="w-7 h-7 text-white">{preview}</span>}
        </Link>

        {/* Content */}
        <Link to={href} className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-slate-700 transition-colors">
              {title}
            </h3>
            {isPublic ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-medium rounded-full">
                <Globe className="w-3 h-3" />
                Public
              </span>
            ) : (
              <Lock className="w-4 h-4 text-slate-400" />
            )}
          </div>
          {description && (
            <p className="text-sm text-slate-500 truncate mb-2">{description}</p>
          )}
          <div className="flex items-center gap-4 text-xs text-slate-400">
            {itemCount !== undefined && (
              <span className="flex items-center gap-1.5">
                {itemCount} {itemLabel}
              </span>
            )}
            {updatedAt && (
              <span className="flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" />
                {formatDate(updatedAt)}
              </span>
            )}
          </div>
        </Link>

        {/* Quick Actions */}
        {quickActions && (
          <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            {quickActions}
          </div>
        )}

        {/* Menu */}
        {onMenuClick && (
          <div className="relative shrink-0">
            <button
              onClick={onMenuClick}
              className={clsx(
                'p-2 rounded-xl transition-all',
                isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'
              )}
            >
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>
            {isMenuOpen && menuContent}
          </div>
        )}
      </div>
    )
  }

  // Grid view
  return (
    <div
      className={clsx(
        'group relative bg-white rounded-xl border border-slate-200 overflow-hidden',
        'hover:shadow-xl transition-all duration-300',
        accent.hover,
        isArchived && 'opacity-60',
        className
      )}
    >
      {/* Preview Area */}
      <Link
        to={href}
        className="block h-40 bg-gradient-to-br from-slate-50 to-slate-100 relative overflow-hidden"
      >
        {preview}

        {/* Status Badge */}
        <div className="absolute top-3 right-3">
          {isPublic ? (
            <span className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500 text-white text-xs font-medium rounded-full shadow-lg">
              <Globe className="w-3 h-3" />
              Public
            </span>
          ) : (
            <span className="flex items-center gap-1 px-2.5 py-1 bg-slate-700/80 backdrop-blur-sm text-white text-xs font-medium rounded-full">
              <Lock className="w-3 h-3" />
              Private
            </span>
          )}
        </div>

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center pb-4">
          <span className="px-4 py-2 bg-white rounded-lg shadow-xl text-sm font-medium text-slate-900">
            View
          </span>
        </div>
      </Link>

      {/* Card Content */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <Link to={href} className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-slate-700 transition-colors">
              {title}
            </h3>
            {description && (
              <p className="text-sm text-slate-500 line-clamp-2 mt-1">{description}</p>
            )}
          </Link>

          {onMenuClick && (
            <div className="relative shrink-0">
              <button
                onClick={onMenuClick}
                className={clsx(
                  'p-2 rounded-xl transition-all',
                  isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'
                )}
              >
                <MoreVertical className="w-5 h-5 text-slate-400" />
              </button>
              {isMenuOpen && menuContent}
            </div>
          )}
        </div>

        {/* Meta Info */}
        <div className="flex items-center gap-4 mt-3 pt-3 border-t border-slate-100">
          {itemCount !== undefined && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
              {itemCount} {itemLabel}
            </span>
          )}
          {updatedAt && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {formatDate(updatedAt)}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

export default ListPageCard
