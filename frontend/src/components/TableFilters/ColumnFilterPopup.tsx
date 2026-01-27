import { useState, useEffect, useRef } from 'react'
import { X, Check } from 'lucide-react'
import clsx from 'clsx'
import type {
  ColumnFilter,
  ColumnType,
  FilterOperator,
  FilterValue,
} from './filterTypes'
import { getOperatorsForType } from './filterTypes'

interface ColumnFilterPopupProps {
  columnName: string
  columnDisplayName: string
  columnType: ColumnType
  existingFilter?: ColumnFilter
  onApply: (filter: ColumnFilter) => void
  onClear: () => void
  onClose: () => void
  position?: { top: number; left: number }
}

export default function ColumnFilterPopup({
  columnName,
  columnDisplayName,
  columnType,
  existingFilter,
  onApply,
  onClear,
  onClose,
  position,
}: ColumnFilterPopupProps) {
  const popupRef = useRef<HTMLDivElement>(null)
  const operators = getOperatorsForType(columnType)

  const [selectedOperator, setSelectedOperator] = useState<FilterOperator>(
    existingFilter?.operator || operators[0].value
  )
  const [value, setValue] = useState<FilterValue>(existingFilter?.value ?? '')
  const [value2, setValue2] = useState<FilterValue>(existingFilter?.value2 ?? '')

  const selectedOperatorConfig = operators.find((op) => op.value === selectedOperator)

  // Close on escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  // Close on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (popupRef.current && !popupRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  const handleApply = () => {
    const filter: ColumnFilter = {
      columnName,
      columnDisplayName,
      columnType,
      operator: selectedOperator,
      value,
      value2: selectedOperatorConfig?.requiresSecondValue ? value2 : undefined,
    }
    onApply(filter)
    onClose()
  }

  const handleClear = () => {
    onClear()
    onClose()
  }

  const handleOperatorChange = (newOperator: FilterOperator) => {
    setSelectedOperator(newOperator)
    // Reset values when operator changes
    const newConfig = operators.find((op) => op.value === newOperator)
    if (!newConfig?.requiresValue) {
      setValue('')
      setValue2('')
    }
  }

  const renderValueInput = (
    inputValue: FilterValue,
    onChange: (val: FilterValue) => void,
    placeholder: string = 'Enter value...'
  ) => {
    const inputType = selectedOperatorConfig?.inputType

    if (!selectedOperatorConfig?.requiresValue) {
      return null
    }

    switch (inputType) {
      case 'number':
        return (
          <input
            type="number"
            value={inputValue as number}
            onChange={(e) => onChange(e.target.value ? Number(e.target.value) : '')}
            placeholder={placeholder}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          />
        )

      case 'date':
        return (
          <input
            type="date"
            value={inputValue as string}
            onChange={(e) => onChange(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          />
        )

      case 'boolean':
        return (
          <select
            value={String(inputValue)}
            onChange={(e) => onChange(e.target.value === 'true')}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          >
            <option value="">Select...</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        )

      case 'multiselect':
        // For simplicity, using comma-separated text input
        // A more advanced version could use a proper multiselect component
        return (
          <input
            type="text"
            value={Array.isArray(inputValue) ? inputValue.join(', ') : (inputValue as string)}
            onChange={(e) => {
              const vals = e.target.value.split(',').map((v) => v.trim()).filter(Boolean)
              onChange(vals)
            }}
            placeholder="Enter values separated by commas..."
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          />
        )

      default:
        return (
          <input
            type="text"
            value={inputValue as string}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
          />
        )
    }
  }

  const popupStyle = position
    ? {
        position: 'fixed' as const,
        top: position.top,
        left: position.left,
        zIndex: 50,
      }
    : {}

  return (
    <div
      ref={popupRef}
      style={popupStyle}
      className={clsx(
        'bg-white rounded-xl shadow-xl border border-gray-200 w-72',
        !position && 'absolute top-full left-0 mt-1 z-50'
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div className="text-sm font-medium text-gray-900 truncate pr-2">
          Filter: {columnDisplayName}
        </div>
        <button
          onClick={onClose}
          className="p-1 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      {/* Content */}
      <div className="p-4 space-y-4">
        {/* Operator Selection */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
            Condition
          </label>
          <select
            value={selectedOperator}
            onChange={(e) => handleOperatorChange(e.target.value as FilterOperator)}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none bg-white"
          >
            {operators.map((op) => (
              <option key={op.value} value={op.value}>
                {op.label}
              </option>
            ))}
          </select>
        </div>

        {/* Value Input */}
        {selectedOperatorConfig?.requiresValue && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              Value
            </label>
            {renderValueInput(value, setValue)}
          </div>
        )}

        {/* Second Value Input (for "between" operator) */}
        {selectedOperatorConfig?.requiresSecondValue && (
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">
              And
            </label>
            {renderValueInput(value2, setValue2, 'Enter second value...')}
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex items-center justify-between px-4 py-3 bg-gray-50 border-t border-gray-100 rounded-b-xl">
        <button
          onClick={handleClear}
          className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition-colors"
        >
          Clear
        </button>
        <button
          onClick={handleApply}
          disabled={selectedOperatorConfig?.requiresValue && !value}
          className="flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Check className="w-3.5 h-3.5" />
          Apply
        </button>
      </div>
    </div>
  )
}
