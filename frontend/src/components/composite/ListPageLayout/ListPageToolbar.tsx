/**
 * ListPageToolbar Component
 *
 * A consistent toolbar for list pages with search, sort, filters, and view toggle.
 */

import React, { useRef, useState, useEffect } from 'react'
import clsx from 'clsx'
import {
  Search,
  X,
  SlidersHorizontal,
  ChevronDown,
  Grid3X3,
  List,
  Clock,
  Calendar,
  Type,
  Layers,
} from 'lucide-react'

export type ViewMode = 'grid' | 'list'
export type SortOption = 'updated' | 'created' | 'name' | 'items'

export interface SortOptionConfig {
  value: SortOption
  label: string
  icon: React.ElementType
}

export interface ListPageToolbarProps {
  // Search
  searchValue: string
  onSearchChange: (value: string) => void
  searchPlaceholder?: string

  // Sort (optional - hidden if not provided)
  sortValue?: SortOption
  onSortChange?: (value: SortOption) => void
  sortOptions?: SortOptionConfig[]
  showSortDropdown?: boolean

  // View toggle (optional - hidden if not provided)
  viewMode?: ViewMode
  onViewModeChange?: (mode: ViewMode) => void
  showViewToggle?: boolean

  // Extra controls (right side)
  extraControls?: React.ReactNode

  // Theme color for focus states
  focusColor?: 'teal' | 'emerald' | 'violet' | 'amber' | 'pink' | 'indigo' | 'green'

  className?: string
}

// Default sort options
const defaultSortOptions: SortOptionConfig[] = [
  { value: 'updated', label: 'Last modified', icon: Clock },
  { value: 'created', label: 'Date created', icon: Calendar },
  { value: 'name', label: 'Name', icon: Type },
  { value: 'items', label: 'Item count', icon: Layers },
]

// Focus color classes
const focusColorClasses: Record<string, string> = {
  teal: 'focus:ring-teal-500/20 focus:border-teal-500',
  emerald: 'focus:ring-emerald-500/20 focus:border-emerald-500',
  violet: 'focus:ring-violet-500/20 focus:border-violet-500',
  amber: 'focus:ring-amber-500/20 focus:border-amber-500',
  pink: 'focus:ring-pink-500/20 focus:border-pink-500',
  indigo: 'focus:ring-indigo-500/20 focus:border-indigo-500',
  green: 'focus:ring-green-500/20 focus:border-green-500',
}

const sortActiveClasses: Record<string, string> = {
  teal: 'bg-teal-50 text-teal-700',
  emerald: 'bg-emerald-50 text-emerald-700',
  violet: 'bg-violet-50 text-violet-700',
  amber: 'bg-amber-50 text-amber-700',
  pink: 'bg-pink-50 text-pink-700',
  indigo: 'bg-indigo-50 text-indigo-700',
  green: 'bg-green-50 text-green-700',
}

/**
 * ListPageToolbar - Unified toolbar for list pages
 */
export function ListPageToolbar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  sortValue,
  onSortChange,
  sortOptions = defaultSortOptions,
  showSortDropdown: showSort = true,
  viewMode,
  onViewModeChange,
  showViewToggle = true,
  extraControls,
  focusColor = 'teal',
  className,
}: ListPageToolbarProps) {
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false)
  const sortDropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setIsSortDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const currentSort = sortOptions.find((o) => o.value === sortValue)
  const hasSortControls = showSort && sortValue !== undefined && onSortChange !== undefined
  const hasViewControls = showViewToggle && viewMode !== undefined && onViewModeChange !== undefined

  return (
    <div className={clsx('flex items-center justify-between gap-4', className)}>
      {/* Search */}
      <div className="relative flex-1 max-w-md">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
        <input
          type="text"
          placeholder={searchPlaceholder}
          value={searchValue}
          onChange={(e) => onSearchChange(e.target.value)}
          className={clsx(
            'w-full pl-12 pr-10 py-3 bg-white border border-slate-200 rounded-xl',
            'text-slate-900 placeholder:text-slate-400',
            'focus:outline-none focus:ring-2 transition-all shadow-sm',
            focusColorClasses[focusColor]
          )}
        />
        {searchValue && (
          <button
            onClick={() => onSearchChange('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Controls */}
      <div className="flex items-center gap-3">
        {/* Sort Dropdown */}
        {hasSortControls && (
          <div className="relative" ref={sortDropdownRef}>
            <button
              onClick={() => setIsSortDropdownOpen(!isSortDropdownOpen)}
              className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
            >
              <SlidersHorizontal className="w-4 h-4 text-slate-400" />
              <span>{currentSort?.label || 'Sort'}</span>
              <ChevronDown
                className={clsx(
                  'w-4 h-4 text-slate-400 transition-transform',
                  isSortDropdownOpen && 'rotate-180'
                )}
              />
            </button>

            {isSortDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50">
                {sortOptions.map((option) => {
                  const Icon = option.icon
                  return (
                    <button
                      key={option.value}
                      onClick={() => {
                        onSortChange!(option.value)
                        setIsSortDropdownOpen(false)
                      }}
                      className={clsx(
                        'flex items-center gap-3 w-full px-4 py-2.5 text-sm transition-colors',
                        sortValue === option.value
                          ? sortActiveClasses[focusColor]
                          : 'text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      <Icon className="w-4 h-4" />
                      {option.label}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* View Toggle */}
        {hasViewControls && (
          <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
            <button
              onClick={() => onViewModeChange!('grid')}
              className={clsx(
                'p-2 rounded-lg transition-all',
                viewMode === 'grid'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              )}
              title="Grid view"
            >
              <Grid3X3 className="w-4 h-4" />
            </button>
            <button
              onClick={() => onViewModeChange!('list')}
              className={clsx(
                'p-2 rounded-lg transition-all',
                viewMode === 'list'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-600'
              )}
              title="List view"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Extra controls */}
        {extraControls}
      </div>
    </div>
  )
}

export default ListPageToolbar
