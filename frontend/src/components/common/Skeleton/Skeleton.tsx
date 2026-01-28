/**
 * Skeleton Component
 *
 * Loading placeholder component
 */

import React from 'react'
import clsx from 'clsx'

export interface SkeletonProps {
  width?: string | number
  height?: string | number
  variant?: 'text' | 'circular' | 'rectangular' | 'rounded'
  animation?: 'pulse' | 'wave' | 'none'
  className?: string
}

const variantStyles = {
  text: 'rounded',
  circular: 'rounded-full',
  rectangular: 'rounded-none',
  rounded: 'rounded-xl',
}

/**
 * Skeleton component
 */
export function Skeleton({
  width,
  height,
  variant = 'text',
  animation = 'pulse',
  className,
}: SkeletonProps) {
  const style: React.CSSProperties = {
    width: typeof width === 'number' ? `${width}px` : width,
    height: typeof height === 'number' ? `${height}px` : height || (variant === 'text' ? '1em' : undefined),
  }

  return (
    <div
      className={clsx(
        'bg-slate-200',
        variantStyles[variant],
        animation === 'pulse' && 'animate-pulse',
        className
      )}
      style={style}
    />
  )
}

// Preset skeleton components
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={clsx('space-y-2', className)}>
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton
          key={i}
          height={16}
          width={i === lines - 1 ? '60%' : '100%'}
        />
      ))}
    </div>
  )
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={clsx('bg-white rounded-xl border border-slate-200 overflow-hidden', className)}>
      <Skeleton height={160} variant="rectangular" />
      <div className="p-5 space-y-3">
        <Skeleton height={20} width="70%" />
        <Skeleton height={16} width="40%" />
      </div>
    </div>
  )
}

export function SkeletonAvatar({ size = 40 }: { size?: number }) {
  return <Skeleton width={size} height={size} variant="circular" />
}

export function SkeletonButton({ width = 100, height = 40 }: { width?: number; height?: number }) {
  return <Skeleton width={width} height={height} variant="rounded" />
}

export default Skeleton
