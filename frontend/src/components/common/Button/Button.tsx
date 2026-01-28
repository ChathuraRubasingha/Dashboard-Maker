/**
 * Button Component
 *
 * A versatile button component with multiple variants and sizes
 */

import React, { forwardRef } from 'react'
import clsx from 'clsx'
import { Loader2 } from 'lucide-react'

// Button variants
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success' | 'outline'
export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
  isFullWidth?: boolean
  leftIcon?: React.ReactNode
  rightIcon?: React.ReactNode
  children?: React.ReactNode
}

// Style definitions
const baseStyles = `
  inline-flex items-center justify-center
  font-medium
  transition-all duration-200 ease-out
  focus:outline-none focus:ring-2 focus:ring-offset-2
  disabled:opacity-50 disabled:cursor-not-allowed
  select-none
`

const variantStyles: Record<ButtonVariant, string> = {
  primary: `
    bg-gradient-to-r from-teal-500 to-emerald-500
    hover:from-teal-600 hover:to-emerald-600
    text-white
    shadow-lg shadow-teal-500/25
    hover:shadow-teal-500/40
    focus:ring-teal-500
    active:scale-[0.98]
  `,
  secondary: `
    bg-white
    text-slate-700
    border border-slate-300
    hover:bg-slate-50
    hover:border-slate-400
    focus:ring-slate-500
    shadow-sm
    active:scale-[0.98]
  `,
  ghost: `
    bg-transparent
    text-slate-600
    hover:bg-slate-100
    hover:text-slate-900
    focus:ring-slate-500
  `,
  danger: `
    bg-red-600
    text-white
    hover:bg-red-700
    focus:ring-red-500
    shadow-sm
    active:scale-[0.98]
  `,
  success: `
    bg-emerald-600
    text-white
    hover:bg-emerald-700
    focus:ring-emerald-500
    shadow-sm
    active:scale-[0.98]
  `,
  outline: `
    bg-transparent
    text-teal-600
    border border-teal-500
    hover:bg-teal-50
    focus:ring-teal-500
  `,
}

const sizeStyles: Record<ButtonSize, string> = {
  xs: 'px-2.5 py-1.5 text-xs rounded-md gap-1',
  sm: 'px-3 py-2 text-sm rounded-lg gap-1.5',
  md: 'px-4 py-2.5 text-sm rounded-lg gap-2',
  lg: 'px-5 py-3 text-base rounded-lg gap-2',
  xl: 'px-6 py-3.5 text-base rounded-xl gap-2.5',
}

const iconOnlySizeStyles: Record<ButtonSize, string> = {
  xs: 'p-1.5',
  sm: 'p-2',
  md: 'p-2.5',
  lg: 'p-3',
  xl: 'p-3.5',
}

/**
 * Button component
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      isFullWidth = false,
      leftIcon,
      rightIcon,
      children,
      className,
      disabled,
      ...props
    },
    ref
  ) => {
    const isIconOnly = !children && (leftIcon || rightIcon)
    const isDisabled = disabled || isLoading

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        className={clsx(
          baseStyles,
          variantStyles[variant],
          isIconOnly ? iconOnlySizeStyles[size] : sizeStyles[size],
          isFullWidth && 'w-full',
          className
        )}
        {...props}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            {children && <span>{children}</span>}
          </>
        ) : (
          <>
            {leftIcon && <span className="flex-shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="flex-shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    )
  }
)

Button.displayName = 'Button'

export default Button
