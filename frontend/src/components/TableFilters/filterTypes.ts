// Filter operator types based on column data type
export type TextFilterOperator =
  | 'equals'
  | 'not_equals'
  | 'contains'
  | 'not_contains'
  | 'starts_with'
  | 'ends_with'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_one_of'

export type NumericFilterOperator =
  | 'equals'
  | 'not_equals'
  | 'greater_than'
  | 'less_than'
  | 'greater_than_or_equal'
  | 'less_than_or_equal'
  | 'between'
  | 'is_empty'
  | 'is_not_empty'
  | 'is_one_of'

export type DateFilterOperator =
  | 'equals'
  | 'not_equals'
  | 'after'
  | 'before'
  | 'on_or_after'
  | 'on_or_before'
  | 'between'
  | 'is_empty'
  | 'is_not_empty'

export type BooleanFilterOperator = 'equals' | 'is_empty' | 'is_not_empty'

export type FilterOperator =
  | TextFilterOperator
  | NumericFilterOperator
  | DateFilterOperator
  | BooleanFilterOperator

// Column type categories (mapped from Metabase base_type)
export type ColumnType = 'text' | 'numeric' | 'date' | 'boolean' | 'unknown'

// Single filter definition
export interface ColumnFilter {
  columnName: string
  columnDisplayName: string
  columnType: ColumnType
  operator: FilterOperator
  value: FilterValue
  // For "between" operator
  value2?: FilterValue
}

// Filter value can be various types
export type FilterValue = string | number | boolean | Date | string[] | number[] | null

// Operator configuration for UI
export interface OperatorConfig {
  value: FilterOperator
  label: string
  requiresValue: boolean
  requiresSecondValue?: boolean // For "between"
  inputType?: 'text' | 'number' | 'date' | 'boolean' | 'multiselect'
}

// Operators grouped by column type
export const TEXT_OPERATORS: OperatorConfig[] = [
  { value: 'equals', label: 'Equals', requiresValue: true, inputType: 'text' },
  { value: 'not_equals', label: 'Does not equal', requiresValue: true, inputType: 'text' },
  { value: 'contains', label: 'Contains', requiresValue: true, inputType: 'text' },
  { value: 'not_contains', label: 'Does not contain', requiresValue: true, inputType: 'text' },
  { value: 'starts_with', label: 'Starts with', requiresValue: true, inputType: 'text' },
  { value: 'ends_with', label: 'Ends with', requiresValue: true, inputType: 'text' },
  { value: 'is_empty', label: 'Is empty', requiresValue: false },
  { value: 'is_not_empty', label: 'Is not empty', requiresValue: false },
  { value: 'is_one_of', label: 'Is one of', requiresValue: true, inputType: 'multiselect' },
]

export const NUMERIC_OPERATORS: OperatorConfig[] = [
  { value: 'equals', label: 'Equals', requiresValue: true, inputType: 'number' },
  { value: 'not_equals', label: 'Does not equal', requiresValue: true, inputType: 'number' },
  { value: 'greater_than', label: 'Greater than', requiresValue: true, inputType: 'number' },
  { value: 'less_than', label: 'Less than', requiresValue: true, inputType: 'number' },
  { value: 'greater_than_or_equal', label: 'Greater than or equal', requiresValue: true, inputType: 'number' },
  { value: 'less_than_or_equal', label: 'Less than or equal', requiresValue: true, inputType: 'number' },
  { value: 'between', label: 'Between', requiresValue: true, requiresSecondValue: true, inputType: 'number' },
  { value: 'is_empty', label: 'Is empty', requiresValue: false },
  { value: 'is_not_empty', label: 'Is not empty', requiresValue: false },
  { value: 'is_one_of', label: 'Is one of', requiresValue: true, inputType: 'multiselect' },
]

export const DATE_OPERATORS: OperatorConfig[] = [
  { value: 'equals', label: 'On', requiresValue: true, inputType: 'date' },
  { value: 'not_equals', label: 'Not on', requiresValue: true, inputType: 'date' },
  { value: 'after', label: 'After', requiresValue: true, inputType: 'date' },
  { value: 'before', label: 'Before', requiresValue: true, inputType: 'date' },
  { value: 'on_or_after', label: 'On or after', requiresValue: true, inputType: 'date' },
  { value: 'on_or_before', label: 'On or before', requiresValue: true, inputType: 'date' },
  { value: 'between', label: 'Between', requiresValue: true, requiresSecondValue: true, inputType: 'date' },
  { value: 'is_empty', label: 'Is empty', requiresValue: false },
  { value: 'is_not_empty', label: 'Is not empty', requiresValue: false },
]

export const BOOLEAN_OPERATORS: OperatorConfig[] = [
  { value: 'equals', label: 'Is', requiresValue: true, inputType: 'boolean' },
  { value: 'is_empty', label: 'Is empty', requiresValue: false },
  { value: 'is_not_empty', label: 'Is not empty', requiresValue: false },
]

// Get operators for a given column type
export function getOperatorsForType(columnType: ColumnType): OperatorConfig[] {
  switch (columnType) {
    case 'text':
      return TEXT_OPERATORS
    case 'numeric':
      return NUMERIC_OPERATORS
    case 'date':
      return DATE_OPERATORS
    case 'boolean':
      return BOOLEAN_OPERATORS
    default:
      return TEXT_OPERATORS // Default to text operators for unknown types
  }
}

// Map Metabase base_type to our ColumnType
export function getColumnTypeFromBaseType(baseType?: string): ColumnType {
  if (!baseType) return 'unknown'

  const lowerType = baseType.toLowerCase()

  // Numeric types
  if (
    lowerType.includes('integer') ||
    lowerType.includes('float') ||
    lowerType.includes('decimal') ||
    lowerType.includes('number') ||
    lowerType.includes('biginteger')
  ) {
    return 'numeric'
  }

  // Date/DateTime types
  if (
    lowerType.includes('date') ||
    lowerType.includes('time') ||
    lowerType.includes('timestamp')
  ) {
    return 'date'
  }

  // Boolean types
  if (lowerType.includes('boolean')) {
    return 'boolean'
  }

  // Text types (default)
  if (
    lowerType.includes('text') ||
    lowerType.includes('string') ||
    lowerType.includes('char') ||
    lowerType.includes('varchar')
  ) {
    return 'text'
  }

  return 'text' // Default to text
}
