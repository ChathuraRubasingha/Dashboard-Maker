/**
 * EmptyState Component
 *
 * A placeholder component for empty states
 */

import React from 'react'
import clsx from 'clsx'
import { Inbox } from 'lucide-react'

export interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description?: string
  action?: React.ReactNode
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

const sizeStyles = {
  sm: {
    container: 'py-8',
    iconWrapper: 'w-12 h-12 mb-3',
    icon: 'w-6 h-6',
    title: 'text-base',
    description: 'text-sm',
  },
  md: {
    container: 'py-12',
    iconWrapper: 'w-16 h-16 mb-4',
    icon: 'w-8 h-8',
    title: 'text-lg',
    description: 'text-sm',
  },
  lg: {
    container: 'py-20',
    iconWrapper: 'w-24 h-24 mb-6',
    icon: 'w-12 h-12',
    title: 'text-xl',
    description: 'text-base',
  },
}

/**
 * EmptyState component
 */
export function EmptyState({
  icon,
  title,
  description,
  action,
  size = 'md',
  className,
}: EmptyStateProps) {
  const styles = sizeStyles[size]

  return (
    <div className={clsx('flex flex-col items-center justify-center', styles.container, className)}>
      <div
        className={clsx(
          'bg-slate-100 rounded-2xl flex items-center justify-center',
          styles.iconWrapper
        )}
      >
        {icon ? (
          <span className={clsx('text-slate-400', styles.icon)}>{icon}</span>
        ) : (
          <Inbox className={clsx('text-slate-400', styles.icon)} />
        )}
      </div>

      <h3 className={clsx('font-semibold text-slate-900 text-center', styles.title)}>
        {title}
      </h3>

      {description && (
        <p className={clsx('text-slate-500 text-center mt-1 max-w-sm', styles.description)}>
          {description}
        </p>
      )}

      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

// Preset empty states
export function NoDataEmptyState({ action }: { action?: React.ReactNode }) {
  return (
    <EmptyState
      title="No data available"
      description="There's no data to display at the moment."
      action={action}
    />
  )
}

export function NoResultsEmptyState({
  searchQuery,
  action,
}: {
  searchQuery?: string
  action?: React.ReactNode
}) {
  return (
    <EmptyState
      title="No results found"
      description={
        searchQuery
          ? `No results match "${searchQuery}". Try a different search term.`
          : 'Try adjusting your search or filters.'
      }
      action={action}
    />
  )
}

export function ErrorEmptyState({
  message,
  action,
}: {
  message?: string
  action?: React.ReactNode
}) {
  return (
    <EmptyState
      title="Something went wrong"
      description={message || 'An error occurred while loading the data.'}
      action={action}
    />
  )
}

export default EmptyState
