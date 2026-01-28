/**
 * Input Component
 *
 * A flexible input component with label, helper text, and error states
 */

import React, { forwardRef } from 'react'
import clsx from 'clsx'

export type InputSize = 'sm' | 'md' | 'lg'
export type InputState = 'default' | 'error' | 'success'

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string
  helperText?: string
  error?: string
  size?: InputSize
  state?: InputState
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  isFullWidth?: boolean
}

// Style definitions
const baseStyles = `
  w-full
  bg-white
  border
  text-slate-900
  placeholder:text-slate-400
  transition-all duration-200
  focus:outline-none focus:ring-2
`

const stateStyles: Record<InputState, string> = {
  default: 'border-slate-300 focus:border-teal-500 focus:ring-teal-500/20',
  error: 'border-red-500 focus:border-red-500 focus:ring-red-500/20',
  success: 'border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/20',
}

const sizeStyles: Record<InputSize, string> = {
  sm: 'px-3 py-2 text-sm rounded-lg',
  md: 'px-4 py-2.5 text-sm rounded-lg',
  lg: 'px-4 py-3 text-base rounded-xl',
}

const iconPaddingLeft: Record<InputSize, string> = {
  sm: 'pl-9',
  md: 'pl-10',
  lg: 'pl-11',
}

const iconPaddingRight: Record<InputSize, string> = {
  sm: 'pr-9',
  md: 'pr-10',
  lg: 'pr-11',
}

const iconSizes: Record<InputSize, string> = {
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
  lg: 'w-5 h-5',
}

const iconPositions: Record<InputSize, string> = {
  sm: 'left-3',
  md: 'left-3',
  lg: 'left-4',
}

/**
 * Input component
 */
export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      label,
      helperText,
      error,
      size = 'md',
      state: stateProp,
      leftIcon,
      rightIcon,
      isFullWidth = true,
      className,
      disabled,
      id,
      ...props
    },
    ref
  ) => {
    // Determine state based on error prop
    const state = error ? 'error' : stateProp || 'default'
    const inputId = id || label?.toLowerCase().replace(/\s/g, '-')

    return (
      <div className={clsx(isFullWidth ? 'w-full' : 'w-auto')}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            {label}
          </label>
        )}

        <div className="relative">
          {leftIcon && (
            <div
              className={clsx(
                'absolute top-1/2 -translate-y-1/2 text-slate-400',
                iconPositions[size]
              )}
            >
              <span className={iconSizes[size]}>{leftIcon}</span>
            </div>
          )}

          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            className={clsx(
              baseStyles,
              stateStyles[state],
              sizeStyles[size],
              leftIcon && iconPaddingLeft[size],
              rightIcon && iconPaddingRight[size],
              disabled && 'bg-slate-50 cursor-not-allowed opacity-60',
              className
            )}
            {...props}
          />

          {rightIcon && (
            <div
              className={clsx(
                'absolute top-1/2 -translate-y-1/2 right-3 text-slate-400',
                iconSizes[size]
              )}
            >
              {rightIcon}
            </div>
          )}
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

Input.displayName = 'Input'

// Textarea variant
export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  helperText?: string
  error?: string
  state?: InputState
  isFullWidth?: boolean
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  (
    {
      label,
      helperText,
      error,
      state: stateProp,
      isFullWidth = true,
      className,
      disabled,
      id,
      rows = 3,
      ...props
    },
    ref
  ) => {
    const state = error ? 'error' : stateProp || 'default'
    const inputId = id || label?.toLowerCase().replace(/\s/g, '-')

    return (
      <div className={clsx(isFullWidth ? 'w-full' : 'w-auto')}>
        {label && (
          <label
            htmlFor={inputId}
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            {label}
          </label>
        )}

        <textarea
          ref={ref}
          id={inputId}
          rows={rows}
          disabled={disabled}
          className={clsx(
            baseStyles,
            stateStyles[state],
            'px-4 py-3 text-sm rounded-xl resize-none',
            disabled && 'bg-slate-50 cursor-not-allowed opacity-60',
            className
          )}
          {...props}
        />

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

Textarea.displayName = 'Textarea'

export default Input
