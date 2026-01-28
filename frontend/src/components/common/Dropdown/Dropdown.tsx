/**
 * Dropdown Component
 *
 * A dropdown menu component for actions and navigation
 */

import React, { useState, useRef, useEffect, useCallback } from 'react'
import clsx from 'clsx'

export interface DropdownItem {
  key: string
  label: string
  icon?: React.ReactNode
  onClick?: () => void
  disabled?: boolean
  danger?: boolean
  divider?: boolean
}

export interface DropdownProps {
  trigger: React.ReactNode
  items: DropdownItem[]
  align?: 'left' | 'right'
  width?: 'auto' | 'sm' | 'md' | 'lg'
  className?: string
}

const widthStyles = {
  auto: 'min-w-[12rem]',
  sm: 'w-40',
  md: 'w-52',
  lg: 'w-64',
}

/**
 * Dropdown component
 */
export function Dropdown({
  trigger,
  items,
  align = 'right',
  width = 'auto',
  className,
}: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close on outside click
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
      setIsOpen(false)
    }
  }, [])

  // Close on escape
  const handleEscape = useCallback((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setIsOpen(false)
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscape)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, handleClickOutside, handleEscape])

  const handleItemClick = (item: DropdownItem) => {
    if (item.disabled) return
    item.onClick?.()
    setIsOpen(false)
  }

  return (
    <div ref={dropdownRef} className={clsx('relative', className)}>
      {/* Trigger */}
      <div onClick={() => setIsOpen(!isOpen)} className="cursor-pointer">
        {trigger}
      </div>

      {/* Menu */}
      {isOpen && (
        <>
          {/* Backdrop for mobile */}
          <div className="fixed inset-0 z-40 md:hidden" onClick={() => setIsOpen(false)} />

          <div
            className={clsx(
              'absolute z-50 mt-2 bg-white rounded-xl shadow-xl border border-slate-200 py-1 overflow-hidden',
              widthStyles[width],
              align === 'right' ? 'right-0' : 'left-0'
            )}
          >
            {items.map((item) => {
              if (item.divider) {
                return <div key={item.key} className="my-1 border-t border-slate-100" />
              }

              return (
                <button
                  key={item.key}
                  onClick={() => handleItemClick(item)}
                  disabled={item.disabled}
                  className={clsx(
                    'flex items-center gap-3 w-full px-4 py-2.5 text-sm transition-colors text-left',
                    item.disabled && 'opacity-50 cursor-not-allowed',
                    item.danger
                      ? 'text-red-600 hover:bg-red-50'
                      : 'text-slate-700 hover:bg-slate-50'
                  )}
                >
                  {item.icon && (
                    <span className={clsx('w-4 h-4 flex-shrink-0', item.danger ? 'text-red-500' : 'text-slate-400')}>
                      {item.icon}
                    </span>
                  )}
                  {item.label}
                </button>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

// Icon Button for triggering dropdown
export interface DropdownTriggerButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  icon: React.ReactNode
  isActive?: boolean
}

export function DropdownTriggerButton({
  icon,
  isActive,
  className,
  ...props
}: DropdownTriggerButtonProps) {
  return (
    <button
      className={clsx(
        'p-2 rounded-xl transition-all',
        isActive ? 'bg-slate-100' : 'hover:bg-slate-100',
        className
      )}
      {...props}
    >
      <span className="w-5 h-5 text-slate-400">{icon}</span>
    </button>
  )
}

export default Dropdown
