import { useState, useCallback, useMemo, useEffect, useRef } from 'react'
import type { ColumnFilter, ColumnType, FilterOperator, FilterValue } from './filterTypes'

interface UseTableFiltersOptions {
  // Callback when filters change (debounced)
  onFiltersChange?: (filters: ColumnFilter[]) => void
  // Debounce delay in milliseconds
  debounceMs?: number
  // Initial filters
  initialFilters?: ColumnFilter[]
}

interface UseTableFiltersReturn {
  // Current active filters
  filters: ColumnFilter[]
  // Add or update a filter
  addFilter: (filter: ColumnFilter) => void
  // Remove a filter by column name
  removeFilter: (columnName: string) => void
  // Remove all filters
  clearFilters: () => void
  // Check if a column has an active filter
  hasFilter: (columnName: string) => boolean
  // Get filter for a specific column
  getFilter: (columnName: string) => ColumnFilter | undefined
  // Update an existing filter
  updateFilter: (columnName: string, updates: Partial<Omit<ColumnFilter, 'columnName'>>) => void
  // Check if there are any active filters
  hasActiveFilters: boolean
}

export function useTableFilters(options: UseTableFiltersOptions = {}): UseTableFiltersReturn {
  const {
    onFiltersChange,
    debounceMs = 500,
    initialFilters = [],
  } = options

  const [filters, setFilters] = useState<ColumnFilter[]>(initialFilters)
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isFirstRender = useRef(true)
  // Use ref to store callback to avoid infinite loops from callback identity changes
  const onFiltersChangeRef = useRef(onFiltersChange)

  // Keep the ref updated
  useEffect(() => {
    onFiltersChangeRef.current = onFiltersChange
  }, [onFiltersChange])

  // Debounced callback for filter changes
  useEffect(() => {
    // Skip the first render
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }

    if (onFiltersChangeRef.current) {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }

      debounceTimerRef.current = setTimeout(() => {
        onFiltersChangeRef.current?.(filters)
      }, debounceMs)
    }

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [filters, debounceMs])

  // Add or replace a filter
  const addFilter = useCallback((filter: ColumnFilter) => {
    setFilters((prev) => {
      // Remove any existing filter for this column
      const filtered = prev.filter((f) => f.columnName !== filter.columnName)
      return [...filtered, filter]
    })
  }, [])

  // Remove a filter by column name
  const removeFilter = useCallback((columnName: string) => {
    setFilters((prev) => prev.filter((f) => f.columnName !== columnName))
  }, [])

  // Clear all filters
  const clearFilters = useCallback(() => {
    setFilters([])
  }, [])

  // Check if a column has an active filter
  const hasFilter = useCallback(
    (columnName: string) => {
      return filters.some((f) => f.columnName === columnName)
    },
    [filters]
  )

  // Get filter for a specific column
  const getFilter = useCallback(
    (columnName: string) => {
      return filters.find((f) => f.columnName === columnName)
    },
    [filters]
  )

  // Update an existing filter
  const updateFilter = useCallback(
    (columnName: string, updates: Partial<Omit<ColumnFilter, 'columnName'>>) => {
      setFilters((prev) =>
        prev.map((f) => {
          if (f.columnName === columnName) {
            return { ...f, ...updates }
          }
          return f
        })
      )
    },
    []
  )

  // Check if there are any active filters
  const hasActiveFilters = useMemo(() => filters.length > 0, [filters])

  return {
    filters,
    addFilter,
    removeFilter,
    clearFilters,
    hasFilter,
    getFilter,
    updateFilter,
    hasActiveFilters,
  }
}

// Helper hook to create a new filter with defaults
export function useCreateFilter() {
  return useCallback(
    (
      columnName: string,
      columnDisplayName: string,
      columnType: ColumnType,
      operator: FilterOperator,
      value: FilterValue,
      value2?: FilterValue
    ): ColumnFilter => ({
      columnName,
      columnDisplayName,
      columnType,
      operator,
      value,
      value2,
    }),
    []
  )
}
