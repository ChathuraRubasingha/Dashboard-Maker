/**
 * SearchBar Component
 *
 * A search input with optional filtering capabilities
 */

import React, { forwardRef } from 'react'
import clsx from 'clsx'
import { Search, X } from 'lucide-react'

export interface SearchBarProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  value: string
  onValueChange: (value: string) => void
  size?: 'sm' | 'md' | 'lg'
  showClearButton?: boolean
  isFullWidth?: boolean
}

const sizeStyles = {
  sm: {
    container: 'h-9',
    input: 'pl-9 pr-3 text-sm',
    icon: 'left-3 w-4 h-4',
    clear: 'right-2 w-4 h-4',
  },
  md: {
    container: 'h-11',
    input: 'pl-11 pr-4 text-sm',
    icon: 'left-4 w-5 h-5',
    clear: 'right-3 w-4 h-4',
  },
  lg: {
    container: 'h-12',
    input: 'pl-12 pr-4 text-base',
    icon: 'left-4 w-5 h-5',
    clear: 'right-4 w-5 h-5',
  },
}

/**
 * SearchBar component
 */
export const SearchBar = forwardRef<HTMLInputElement, SearchBarProps>(
  (
    {
      value,
      onValueChange,
      size = 'md',
      showClearButton = true,
      isFullWidth = false,
      placeholder = 'Search...',
      className,
      ...props
    },
    ref
  ) => {
    const styles = sizeStyles[size]

    return (
      <div className={clsx('relative', isFullWidth ? 'w-full' : 'flex-1 max-w-md', className)}>
        {/* Search icon */}
        <Search
          className={clsx(
            'absolute top-1/2 -translate-y-1/2 text-slate-400',
            styles.icon
          )}
        />

        {/* Input */}
        <input
          ref={ref}
          type="text"
          value={value}
          onChange={(e) => onValueChange(e.target.value)}
          placeholder={placeholder}
          className={clsx(
            'w-full bg-white border border-slate-200 rounded-xl',
            'text-slate-900 placeholder:text-slate-400',
            'focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500',
            'transition-all shadow-sm',
            styles.container,
            styles.input,
            showClearButton && value && 'pr-10'
          )}
          {...props}
        />

        {/* Clear button */}
        {showClearButton && value && (
          <button
            type="button"
            onClick={() => onValueChange('')}
            className={clsx(
              'absolute top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors',
              styles.clear
            )}
            aria-label="Clear search"
          >
            <X className="w-full h-full" />
          </button>
        )}
      </div>
    )
  }
)

SearchBar.displayName = 'SearchBar'

export default SearchBar
