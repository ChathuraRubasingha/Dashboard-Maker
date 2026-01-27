import { useEffect } from 'react'
import {
  Table,
  BarChart3,
  LineChart,
  AreaChart,
  PieChart,
  ScatterChart,
  Radar,
  Filter,
  Layers2,
  ChevronLeft,
  Layers,
  AlertCircle,
} from 'lucide-react'
import clsx from 'clsx'
import type { VisualizationType } from '../types'

// Chart limits
const CHART_LIMITS = {
  bar: { maxColumns: 8, maxRows: 50 },
  line: { maxColumns: 8, maxRows: 100 },
  area: { maxColumns: 6, maxRows: 100 },
  pie: { maxColumns: 2, maxRows: 12 }, // Pie needs exactly 2 columns (label + value)
  scatter: { maxColumns: 3, maxRows: 500 }, // X, Y, and optional size
  radar: { maxColumns: 8, maxRows: 10 }, // Multiple metrics, few entities
  funnel: { maxColumns: 2, maxRows: 10 }, // Stage name + value
  composed: { maxColumns: 6, maxRows: 50 }, // Bar + Line combined
}

interface VisualizationTypePanelProps {
  selectedType: VisualizationType
  onTypeChange: (type: VisualizationType) => void
  isCollapsed: boolean
  onToggleCollapse: () => void
  columnCount?: number
  rowCount?: number
}

// Visualization type configuration with icons, labels, and colors
const VISUALIZATION_TYPE_CONFIG: Record<
  string,
  {
    icon: typeof Table
    label: string
    description: string
    color: {
      bg: string
      text: string
      active: string
      activeBg: string
    }
  }
> = {
  table: {
    icon: Table,
    label: 'Table',
    description: 'Display data in rows and columns',
    color: {
      bg: 'bg-slate-100',
      text: 'text-slate-600',
      active: 'text-white',
      activeBg: 'bg-slate-600',
    },
  },
  bar: {
    icon: BarChart3,
    label: 'Bar Chart',
    description: 'Compare values across categories',
    color: {
      bg: 'bg-blue-100',
      text: 'text-blue-600',
      active: 'text-white',
      activeBg: 'bg-blue-600',
    },
  },
  line: {
    icon: LineChart,
    label: 'Line Chart',
    description: 'Show trends over time',
    color: {
      bg: 'bg-emerald-100',
      text: 'text-emerald-600',
      active: 'text-white',
      activeBg: 'bg-emerald-600',
    },
  },
  area: {
    icon: AreaChart,
    label: 'Area Chart',
    description: 'Visualize cumulative totals',
    color: {
      bg: 'bg-purple-100',
      text: 'text-purple-600',
      active: 'text-white',
      activeBg: 'bg-purple-600',
    },
  },
  pie: {
    icon: PieChart,
    label: 'Pie Chart',
    description: 'Show proportions of a whole',
    color: {
      bg: 'bg-orange-100',
      text: 'text-orange-600',
      active: 'text-white',
      activeBg: 'bg-orange-600',
    },
  },
  scatter: {
    icon: ScatterChart,
    label: 'Scatter Plot',
    description: 'Show correlation between variables',
    color: {
      bg: 'bg-cyan-100',
      text: 'text-cyan-600',
      active: 'text-white',
      activeBg: 'bg-cyan-600',
    },
  },
  radar: {
    icon: Radar,
    label: 'Radar Chart',
    description: 'Compare multiple metrics',
    color: {
      bg: 'bg-indigo-100',
      text: 'text-indigo-600',
      active: 'text-white',
      activeBg: 'bg-indigo-600',
    },
  },
  funnel: {
    icon: Filter,
    label: 'Funnel Chart',
    description: 'Visualize conversion stages',
    color: {
      bg: 'bg-rose-100',
      text: 'text-rose-600',
      active: 'text-white',
      activeBg: 'bg-rose-600',
    },
  },
  composed: {
    icon: Layers2,
    label: 'Composed Chart',
    description: 'Combine bar and line charts',
    color: {
      bg: 'bg-amber-100',
      text: 'text-amber-600',
      active: 'text-white',
      activeBg: 'bg-amber-600',
    },
  },
}

const VISUALIZATION_TYPES: VisualizationType[] = ['table', 'bar', 'line', 'area', 'pie', 'scatter', 'radar', 'funnel', 'composed']

// Check if a chart type is suitable for the data
function getChartSuitability(
  type: VisualizationType,
  columnCount?: number,
  rowCount?: number
): { suitable: boolean; reason?: string } {
  if (type === 'table') return { suitable: true }
  if (!columnCount || !rowCount) return { suitable: true }

  const limits = CHART_LIMITS[type as keyof typeof CHART_LIMITS]
  if (!limits) return { suitable: true }

  // Check column limits (data series)
  if (columnCount > limits.maxColumns) {
    if (type === 'pie') {
      return {
        suitable: false,
        reason: `Pie chart needs 2 columns (got ${columnCount})`,
      }
    }
    if (type === 'scatter') {
      return {
        suitable: false,
        reason: `Scatter needs 2-3 columns (got ${columnCount})`,
      }
    }
    if (type === 'funnel') {
      return {
        suitable: false,
        reason: `Funnel needs 2 columns (got ${columnCount})`,
      }
    }
    return {
      suitable: false,
      reason: `Too many columns (${columnCount}). Max: ${limits.maxColumns}`,
    }
  }

  // Minimum column requirements
  if (type === 'scatter' && columnCount < 2) {
    return {
      suitable: false,
      reason: `Scatter needs at least 2 columns (got ${columnCount})`,
    }
  }

  // Check row limits
  if (rowCount > limits.maxRows) {
    return {
      suitable: false,
      reason: `Too many rows (${rowCount}). Max: ${limits.maxRows}`,
    }
  }

  return { suitable: true }
}

export default function VisualizationTypePanel({
  selectedType,
  onTypeChange,
  isCollapsed,
  onToggleCollapse,
  columnCount,
  rowCount,
}: VisualizationTypePanelProps) {
  // Auto-collapse on small screens
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024 && !isCollapsed) {
        onToggleCollapse()
      }
    }

    // Check on mount
    handleResize()

    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, []) // Only run on mount

  return (
    <div
      className={clsx(
        'border-r border-gray-200 bg-white transition-all duration-300 ease-in-out flex flex-col shrink-0',
        isCollapsed ? 'w-[72px]' : 'w-64'
      )}
    >
      {/* Panel Header */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between">
          {!isCollapsed && (
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-gray-500" />
              <h3 className="font-medium text-gray-900 text-sm">Chart Type</h3>
            </div>
          )}
          <button
            onClick={onToggleCollapse}
            className={clsx(
              'p-1.5 hover:bg-gray-100 rounded-lg transition-colors',
              isCollapsed && 'mx-auto'
            )}
            title={isCollapsed ? 'Expand panel' : 'Collapse panel'}
          >
            <ChevronLeft
              className={clsx(
                'w-4 h-4 text-gray-500 transition-transform duration-300',
                isCollapsed && 'rotate-180'
              )}
            />
          </button>
        </div>
      </div>

      {/* Type Options */}
      <div className="flex-1 overflow-y-auto p-2">
        <div className="space-y-1">
          {VISUALIZATION_TYPES.map((type) => {
            const config = VISUALIZATION_TYPE_CONFIG[type]
            const Icon = config.icon
            const isActive = selectedType === type
            const suitability = getChartSuitability(type, columnCount, rowCount)
            const isDisabled = !suitability.suitable

            return (
              <button
                key={type}
                onClick={() => !isDisabled && onTypeChange(type)}
                disabled={isDisabled}
                className={clsx(
                  'w-full flex items-center gap-3 rounded-xl transition-all duration-200',
                  isCollapsed ? 'p-3 justify-center' : 'p-3',
                  isDisabled
                    ? 'opacity-50 cursor-not-allowed'
                    : isActive
                      ? `${config.color.activeBg} text-white shadow-lg shadow-${type === 'table' ? 'slate' : type === 'bar' ? 'blue' : type === 'line' ? 'emerald' : type === 'area' ? 'purple' : 'orange'}-500/25`
                      : `hover:${config.color.bg} text-gray-700 hover:text-gray-900`
                )}
                title={isCollapsed ? config.label : (isDisabled ? suitability.reason : undefined)}
              >
                <div
                  className={clsx(
                    'flex items-center justify-center rounded-lg transition-all duration-200',
                    isCollapsed ? 'w-8 h-8' : 'w-10 h-10',
                    isActive ? 'bg-white/20' : config.color.bg
                  )}
                >
                  <Icon
                    className={clsx(
                      'transition-all duration-200',
                      isCollapsed ? 'w-4 h-4' : 'w-5 h-5',
                      isActive ? 'text-white' : config.color.text
                    )}
                  />
                </div>

                {!isCollapsed && (
                  <div className="flex-1 text-left">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={clsx(
                          'text-sm font-medium',
                          isActive ? 'text-white' : 'text-gray-900'
                        )}
                      >
                        {config.label}
                      </span>
                      {isDisabled && (
                        <span className="relative group/tooltip">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
                          <span className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 px-2 py-1 text-xs text-white bg-gray-800 rounded whitespace-nowrap opacity-0 invisible group-hover/tooltip:opacity-100 group-hover/tooltip:visible transition-all z-50">
                            {suitability.reason}
                          </span>
                        </span>
                      )}
                    </div>
                    <div
                      className={clsx(
                        'text-xs',
                        isActive ? 'text-white/70' : 'text-gray-500'
                      )}
                    >
                      {config.description}
                    </div>
                  </div>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Collapsed hint */}
      {isCollapsed && (
        <div className="p-2 border-t border-gray-200">
          <p className="text-[10px] text-gray-400 text-center">
            Click to expand
          </p>
        </div>
      )}
    </div>
  )
}
