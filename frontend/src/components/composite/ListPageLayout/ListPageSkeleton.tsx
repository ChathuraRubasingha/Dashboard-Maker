/**
 * ListPageSkeleton Component
 *
 * Loading skeleton for list pages with grid and list view support.
 */

import clsx from 'clsx'
import { type ViewMode } from './ListPageToolbar'

export interface ListPageSkeletonProps {
  viewMode: ViewMode
  count?: number
  className?: string
}

/**
 * Single skeleton card
 */
function SkeletonCard({ viewMode }: { viewMode: ViewMode }) {
  if (viewMode === 'list') {
    return (
      <div className="flex items-center gap-5 bg-white rounded-xl border border-slate-200 p-4 animate-pulse">
        <div className="w-14 h-14 bg-slate-200 rounded-xl shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-5 bg-slate-200 rounded-lg w-48" />
          <div className="h-4 bg-slate-100 rounded-lg w-32" />
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden animate-pulse">
      <div className="h-40 bg-slate-100" />
      <div className="p-4 space-y-3">
        <div className="h-5 bg-slate-200 rounded-lg w-3/4" />
        <div className="h-4 bg-slate-100 rounded-lg w-1/2" />
        <div className="pt-3 border-t border-slate-100 flex gap-4">
          <div className="h-3 bg-slate-100 rounded w-16" />
          <div className="h-3 bg-slate-100 rounded w-20" />
        </div>
      </div>
    </div>
  )
}

/**
 * ListPageSkeleton - Loading state for list pages
 */
export function ListPageSkeleton({
  viewMode,
  count = 6,
  className,
}: ListPageSkeletonProps) {
  return (
    <div
      className={clsx(
        viewMode === 'grid'
          ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
          : 'space-y-3',
        className
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <SkeletonCard key={i} viewMode={viewMode} />
      ))}
    </div>
  )
}

export default ListPageSkeleton
