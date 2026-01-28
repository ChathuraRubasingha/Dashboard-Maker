/**
 * Card Component
 *
 * A flexible card component with header, body, and footer sections
 */

import React, { forwardRef } from 'react'
import clsx from 'clsx'

// Card variants
export type CardVariant = 'default' | 'elevated' | 'outlined' | 'interactive'
export type CardPadding = 'none' | 'sm' | 'md' | 'lg'

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  padding?: CardPadding
  children?: React.ReactNode
}

// Style definitions
const baseStyles = 'bg-white rounded-xl overflow-hidden'

const variantStyles: Record<CardVariant, string> = {
  default: 'border border-slate-200 shadow-sm',
  elevated: 'border border-slate-200 shadow-md',
  outlined: 'border border-slate-200',
  interactive: `
    border border-slate-200 shadow-sm
    hover:shadow-lg hover:border-teal-300
    cursor-pointer
    transition-all duration-200
  `,
}

const paddingStyles: Record<CardPadding, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
}

/**
 * Card component
 */
export const Card = forwardRef<HTMLDivElement, CardProps>(
  ({ variant = 'default', padding = 'none', className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={clsx(baseStyles, variantStyles[variant], paddingStyles[padding], className)}
        {...props}
      >
        {children}
      </div>
    )
  }
)

Card.displayName = 'Card'

// Card Header
export interface CardHeaderProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  title?: React.ReactNode
  subtitle?: React.ReactNode
  action?: React.ReactNode
  children?: React.ReactNode
}

export const CardHeader = forwardRef<HTMLDivElement, CardHeaderProps>(
  ({ title, subtitle, action, className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={clsx('px-5 py-4 border-b border-slate-100', className)}
        {...props}
      >
        {children || (
          <div className="flex items-center justify-between">
            <div>
              {title && (
                <h3 className="text-base font-semibold text-slate-900">{title}</h3>
              )}
              {subtitle && (
                <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
              )}
            </div>
            {action && <div className="flex-shrink-0">{action}</div>}
          </div>
        )}
      </div>
    )
  }
)

CardHeader.displayName = 'CardHeader'

// Card Body
export interface CardBodyProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode
}

export const CardBody = forwardRef<HTMLDivElement, CardBodyProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div ref={ref} className={clsx('p-5', className)} {...props}>
        {children}
      </div>
    )
  }
)

CardBody.displayName = 'CardBody'

// Card Footer
export interface CardFooterProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode
}

export const CardFooter = forwardRef<HTMLDivElement, CardFooterProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={clsx('px-5 py-4 border-t border-slate-100 bg-slate-50', className)}
        {...props}
      >
        {children}
      </div>
    )
  }
)

CardFooter.displayName = 'CardFooter'

export default Card
