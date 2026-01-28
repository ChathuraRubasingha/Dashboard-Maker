/**
 * ConfirmDialog Component
 *
 * A confirmation dialog for destructive or important actions
 */

import React from 'react'
import clsx from 'clsx'
import { AlertTriangle, Trash2, Info, CheckCircle } from 'lucide-react'
import { Modal, ModalBody, ModalFooter } from '../../common/Modal'
import { Button } from '../../common/Button'

export type ConfirmVariant = 'info' | 'warning' | 'danger' | 'success'

export interface ConfirmDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
  variant?: ConfirmVariant
  isLoading?: boolean
}

const variantConfig: Record<
  ConfirmVariant,
  {
    icon: React.ElementType
    iconBg: string
    iconColor: string
    confirmVariant: 'primary' | 'danger' | 'success'
  }
> = {
  info: {
    icon: Info,
    iconBg: 'bg-blue-100',
    iconColor: 'text-blue-600',
    confirmVariant: 'primary',
  },
  warning: {
    icon: AlertTriangle,
    iconBg: 'bg-amber-100',
    iconColor: 'text-amber-600',
    confirmVariant: 'primary',
  },
  danger: {
    icon: Trash2,
    iconBg: 'bg-red-100',
    iconColor: 'text-red-600',
    confirmVariant: 'danger',
  },
  success: {
    icon: CheckCircle,
    iconBg: 'bg-emerald-100',
    iconColor: 'text-emerald-600',
    confirmVariant: 'success',
  },
}

/**
 * ConfirmDialog component
 */
export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  variant = 'warning',
  isLoading = false,
}: ConfirmDialogProps) {
  const config = variantConfig[variant]
  const Icon = config.icon

  return (
    <Modal isOpen={isOpen} onClose={onClose} size="sm" showCloseButton={false}>
      <ModalBody>
        <div className="flex flex-col items-center text-center">
          <div className={clsx('w-12 h-12 rounded-full flex items-center justify-center mb-4', config.iconBg)}>
            <Icon className={clsx('w-6 h-6', config.iconColor)} />
          </div>

          <h3 className="text-lg font-semibold text-slate-900 mb-2">{title}</h3>

          {message && <p className="text-sm text-slate-500">{message}</p>}
        </div>
      </ModalBody>

      <ModalFooter className="justify-center">
        <Button variant="secondary" onClick={onClose} disabled={isLoading}>
          {cancelText}
        </Button>
        <Button variant={config.confirmVariant} onClick={onConfirm} isLoading={isLoading}>
          {confirmText}
        </Button>
      </ModalFooter>
    </Modal>
  )
}

// Delete-specific confirmation dialog
export interface DeleteConfirmDialogProps {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  itemName?: string
  itemType?: string
  isLoading?: boolean
}

export function DeleteConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  itemName,
  itemType = 'item',
  isLoading = false,
}: DeleteConfirmDialogProps) {
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onClose={onClose}
      onConfirm={onConfirm}
      title={`Delete ${itemType}?`}
      message={
        itemName
          ? `Are you sure you want to delete "${itemName}"? This action cannot be undone.`
          : `Are you sure you want to delete this ${itemType}? This action cannot be undone.`
      }
      confirmText="Delete"
      variant="danger"
      isLoading={isLoading}
    />
  )
}

export default ConfirmDialog
