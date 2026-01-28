/**
 * Select Component
 *
 * A styled select dropdown component
 */

import React, { forwardRef } from 'react'
import clsx from 'clsx'
import { ChevronDown } from 'lucide-react'

export type SelectSize = 'sm' | 'md' | 'lg'

export interface SelectOption {
  value: string | number
  label: string
  disabled?: boolean
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  options: SelectOption[]
  label?: string
  helperText?: string
  error?: string
  size?: SelectSize
  placeholder?: string
  isFullWidth?: boolean
}

const sizeStyles: Record<SelectSize, string> = {
  sm: 'px-3 py-2 text-sm rounded-lg pr-9',
  md: 'px-4 py-2.5 text-sm rounded-lg pr-10',
  lg: 'px-4 py-3 text-base rounded-xl pr-11',
}

const iconPositions: Record<SelectSize, string> = {
  sm: 'right-2.5',
  md: 'right-3',
  lg: 'right-3.5',
}

/**
 * Select component
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      options,
      label,
      helperText,
      error,
      size = 'md',
      placeholder,
      isFullWidth = true,
      className,
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    const selectId = id || label?.toLowerCase().replace(/\s/g, '-')
    const hasError = !!error

    return (
      <div className={clsx(isFullWidth ? 'w-full' : 'w-auto')}>
        {label && (
          <label
            htmlFor={selectId}
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            {label}
          </label>
        )}

        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            disabled={disabled}
            className={clsx(
              'w-full bg-white border appearance-none cursor-pointer',
              'text-slate-900 transition-all duration-200',
              'focus:outline-none focus:ring-2',
              hasError
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                : 'border-slate-300 focus:border-teal-500 focus:ring-teal-500/20',
              sizeStyles[size],
              disabled && 'bg-slate-50 cursor-not-allowed opacity-60',
              className
            )}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={option.disabled}
              >
                {option.label}
              </option>
            ))}
          </select>

          <ChevronDown
            className={clsx(
              'absolute top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none',
              iconPositions[size]
            )}
          />
        </div>

        {(error || helperText) && (
          <p
            className={clsx(
              'mt-1.5 text-xs',
              error ? 'text-red-600' : 'text-slate-500'
            )}
          >
            {error || helperText}
          </p>
        )}
      </div>
    )
  }
)

Select.displayName = 'Select'

export default Select
