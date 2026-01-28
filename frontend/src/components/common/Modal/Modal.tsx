/**
 * Modal Component
 *
 * A flexible modal dialog with header, body, and footer sections
 */

import React, { useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import clsx from 'clsx'
import { X } from 'lucide-react'

export type ModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full'

export interface ModalProps {
  isOpen: boolean
  onClose: () => void
  size?: ModalSize
  closeOnBackdrop?: boolean
  closeOnEscape?: boolean
  showCloseButton?: boolean
  children: React.ReactNode
  className?: string
}

// Size styles
const sizeStyles: Record<ModalSize, string> = {
  sm: 'max-w-md',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
  xl: 'max-w-4xl',
  full: 'max-w-full mx-4',
}

/**
 * Modal component
 */
export function Modal({
  isOpen,
  onClose,
  size = 'md',
  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton = true,
  children,
  className,
}: ModalProps) {
  // Handle escape key
  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && closeOnEscape) {
        onClose()
      }
    },
    [closeOnEscape, onClose]
  )

  // Add/remove event listeners
  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleEscape)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleEscape)
      document.body.style.overflow = ''
    }
  }, [isOpen, handleEscape])

  // Handle backdrop click
  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && closeOnBackdrop) {
      onClose()
    }
  }

  if (!isOpen) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={handleBackdropClick}
      />

      {/* Modal container */}
      <div
        className={clsx(
          'relative w-full bg-white rounded-2xl shadow-2xl overflow-hidden mx-4',
          sizeStyles[size],
          className
        )}
        role="dialog"
        aria-modal="true"
      >
        {showCloseButton && (
          <button
            onClick={onClose}
            className="absolute right-4 top-4 z-10 p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        )}
        {children}
      </div>
    </div>,
    document.body
  )
}

// Modal Header
export interface ModalHeaderProps {
  title?: string
  subtitle?: string
  icon?: React.ReactNode
  className?: string
  children?: React.ReactNode
}

export function ModalHeader({
  title,
  subtitle,
  icon,
  className,
  children,
}: ModalHeaderProps) {
  return (
    <div
      className={clsx(
        'relative bg-gradient-to-br from-teal-50 via-white to-emerald-50/50 border-b border-slate-200 px-6 py-5',
        className
      )}
    >
      {children || (
        <div className="flex items-center gap-3 pr-8">
          {icon && (
            <div className="p-2.5 bg-gradient-to-br from-teal-400 to-emerald-400 rounded-xl shadow-lg shadow-teal-500/20">
              {icon}
            </div>
          )}
          <div>
            {title && (
              <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
            )}
            {subtitle && (
              <p className="text-slate-500 text-sm">{subtitle}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Modal Body
export interface ModalBodyProps {
  className?: string
  children: React.ReactNode
}

export function ModalBody({ className, children }: ModalBodyProps) {
  return (
    <div className={clsx('p-6', className)}>
      {children}
    </div>
  )
}

// Modal Footer
export interface ModalFooterProps {
  className?: string
  children: React.ReactNode
}

export function ModalFooter({ className, children }: ModalFooterProps) {
  return (
    <div
      className={clsx(
        'flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100',
        className
      )}
    >
      {children}
    </div>
  )
}

export default Modal
