import { Filter, X, Loader2 } from 'lucide-react'
import type { ColumnFilter } from './filterTypes'
import FilterChip from './FilterChip'

interface FilterBarProps {
  filters: ColumnFilter[]
  onRemoveFilter: (columnName: string) => void
  onClearAll: () => void
  onFilterClick?: (filter: ColumnFilter) => void
  isLoading?: boolean
}

export default function FilterBar({
  filters,
  onRemoveFilter,
  onClearAll,
  onFilterClick,
  isLoading = false,
}: FilterBarProps) {
  if (filters.length === 0) {
    return null
  }

  return (
    <div className="flex items-center gap-3 px-5 py-3 bg-gray-50 border-b border-gray-200">
      {/* Filter icon and label */}
      <div className="flex items-center gap-2 text-gray-500">
        <Filter className="w-4 h-4" />
        <span className="text-sm font-medium">Filters:</span>
      </div>

      {/* Filter chips */}
      <div className="flex-1 flex flex-wrap items-center gap-2">
        {filters.map((filter) => (
          <FilterChip
            key={filter.columnName}
            filter={filter}
            onRemove={() => onRemoveFilter(filter.columnName)}
            onClick={onFilterClick ? () => onFilterClick(filter) : undefined}
          />
        ))}
      </div>

      {/* Loading indicator */}
      {isLoading && (
        <div className="flex items-center gap-2 text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">Filtering...</span>
        </div>
      )}

      {/* Clear all button */}
      <button
        onClick={onClearAll}
        className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition-colors"
      >
        <X className="w-3.5 h-3.5" />
        Clear all
      </button>
    </div>
  )
}
