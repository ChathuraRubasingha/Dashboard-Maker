import type { ColumnFilter, ColumnType, FilterOperator, FilterValue } from './filterTypes'

// MBQL filter clause type
export type MBQLFilter = [string, ...unknown[]]

// Map our ColumnType to Metabase base-type
function getMetabaseBaseType(columnType: ColumnType): string {
  switch (columnType) {
    case 'numeric':
      return 'type/Number'
    case 'date':
      return 'type/DateTime'
    case 'boolean':
      return 'type/Boolean'
    case 'text':
    default:
      return 'type/Text'
  }
}

// Convert a single filter to MBQL clause
export function filterToMBQL(filter: ColumnFilter): MBQLFilter | null {
  const { columnName, columnType, operator, value, value2 } = filter
  // Use field reference with base-type for proper Metabase filtering
  const fieldRef = ['field', columnName, { 'base-type': getMetabaseBaseType(columnType) }]

  switch (operator) {
    // Text operators
    case 'equals':
      return ['=', fieldRef, value]
    case 'not_equals':
      return ['!=', fieldRef, value]
    case 'contains':
      return ['contains', fieldRef, value, { 'case-sensitive': false }]
    case 'not_contains':
      return ['does-not-contain', fieldRef, value, { 'case-sensitive': false }]
    case 'starts_with':
      return ['starts-with', fieldRef, value, { 'case-sensitive': false }]
    case 'ends_with':
      return ['ends-with', fieldRef, value, { 'case-sensitive': false }]

    // Numeric operators
    case 'greater_than':
      return ['>', fieldRef, value]
    case 'less_than':
      return ['<', fieldRef, value]
    case 'greater_than_or_equal':
      return ['>=', fieldRef, value]
    case 'less_than_or_equal':
      return ['<=', fieldRef, value]
    case 'between':
      return ['between', fieldRef, value, value2]

    // Date operators
    case 'after':
      return ['>', fieldRef, value]
    case 'before':
      return ['<', fieldRef, value]
    case 'on_or_after':
      return ['>=', fieldRef, value]
    case 'on_or_before':
      return ['<=', fieldRef, value]

    // Empty/Not Empty
    case 'is_empty':
      return ['is-null', fieldRef]
    case 'is_not_empty':
      return ['not-null', fieldRef]

    // One of (for multiselect)
    case 'is_one_of':
      if (Array.isArray(value) && value.length > 0) {
        // MBQL uses ['=', fieldRef, val1, val2, ...] for "is one of"
        return ['=', fieldRef, ...(value as unknown[])]
      }
      return null

    default:
      console.warn(`Unknown filter operator: ${operator}`)
      return null
  }
}

// Combine multiple filters into a single MBQL clause
export function combineFiltersToMBQL(filters: ColumnFilter[]): MBQLFilter | null {
  if (filters.length === 0) return null

  const mbqlFilters = filters
    .map(filterToMBQL)
    .filter((f): f is MBQLFilter => f !== null)

  if (mbqlFilters.length === 0) return null
  if (mbqlFilters.length === 1) return mbqlFilters[0]

  // Combine with AND
  return ['and', ...mbqlFilters]
}

// Merge filters with an existing MBQL query
export function mergeFiltersWithQuery(
  baseQuery: Record<string, unknown>,
  filters: ColumnFilter[]
): Record<string, unknown> {
  const filterClause = combineFiltersToMBQL(filters)

  if (!filterClause) {
    return baseQuery
  }

  const query = baseQuery.query as Record<string, unknown> | undefined

  if (!query) {
    return {
      ...baseQuery,
      query: {
        filter: filterClause,
      },
    }
  }

  const existingFilter = query.filter as MBQLFilter | undefined

  if (!existingFilter) {
    return {
      ...baseQuery,
      query: {
        ...query,
        filter: filterClause,
      },
    }
  }

  // Combine existing filter with new filters using AND
  const combinedFilter: MBQLFilter = existingFilter[0] === 'and'
    ? ['and', ...existingFilter.slice(1), filterClause]
    : ['and', existingFilter, filterClause]

  return {
    ...baseQuery,
    query: {
      ...query,
      filter: combinedFilter,
    },
  }
}

// Format a filter value for display
export function formatFilterValue(value: FilterValue, operator: FilterOperator): string {
  if (value === null || value === undefined) return ''

  if (operator === 'is_empty') return 'empty'
  if (operator === 'is_not_empty') return 'not empty'

  if (Array.isArray(value)) {
    return value.join(', ')
  }

  if (value instanceof Date) {
    return value.toLocaleDateString()
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }

  return String(value)
}

// Get a human-readable description of a filter
export function getFilterDescription(filter: ColumnFilter): string {
  const { columnDisplayName, operator, value, value2 } = filter

  const operatorLabels: Record<FilterOperator, string> = {
    equals: 'is',
    not_equals: 'is not',
    contains: 'contains',
    not_contains: 'does not contain',
    starts_with: 'starts with',
    ends_with: 'ends with',
    is_empty: 'is empty',
    is_not_empty: 'is not empty',
    is_one_of: 'is one of',
    greater_than: '>',
    less_than: '<',
    greater_than_or_equal: '>=',
    less_than_or_equal: '<=',
    between: 'between',
    after: 'after',
    before: 'before',
    on_or_after: 'on or after',
    on_or_before: 'on or before',
  }

  const operatorLabel = operatorLabels[operator] || operator

  if (operator === 'is_empty' || operator === 'is_not_empty') {
    return `${columnDisplayName} ${operatorLabel}`
  }

  if (operator === 'between' && value2 !== undefined) {
    return `${columnDisplayName} ${operatorLabel} ${formatFilterValue(value, operator)} and ${formatFilterValue(value2, operator)}`
  }

  return `${columnDisplayName} ${operatorLabel} ${formatFilterValue(value, operator)}`
}

// Generate a unique key for a filter
export function getFilterKey(filter: ColumnFilter): string {
  return `${filter.columnName}-${filter.operator}-${JSON.stringify(filter.value)}`
}
