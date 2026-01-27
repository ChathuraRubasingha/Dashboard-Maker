import { X } from 'lucide-react'
import type { ColumnFilter } from './filterTypes'
import { getFilterDescription } from './filterUtils'

interface FilterChipProps {
  filter: ColumnFilter
  onRemove: () => void
  onClick?: () => void
}

export default function FilterChip({ filter, onRemove, onClick }: FilterChipProps) {
  const description = getFilterDescription(filter)

  return (
    <div
      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-lg text-sm border border-emerald-200 hover:bg-emerald-100 transition-colors group"
    >
      <button
        onClick={onClick}
        className="flex items-center gap-1.5 hover:text-emerald-900"
        title={`Edit filter: ${description}`}
      >
        <span className="font-medium">{filter.columnDisplayName}</span>
        <span className="text-emerald-600">{description.replace(filter.columnDisplayName, '').trim()}</span>
      </button>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
        className="p-0.5 hover:bg-emerald-200 rounded transition-colors"
        title="Remove filter"
      >
        <X className="w-3 h-3" />
      </button>
    </div>
  )
}
