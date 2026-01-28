import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  X,
  BarChart3,
  LineChart,
  PieChart,
  Table2,
  Hash,
  TrendingUp,
  Layers,
  Loader2,
} from 'lucide-react'
import clsx from 'clsx'
import { visualizationService } from '../../services/visualizationService'
import DraggableVizCard from './DraggableVizCard'
import type { Visualization } from '../../types'

interface VisualizationPickerProps {
  isCollapsed: boolean
  onToggleCollapse: () => void
  isDraggingAny?: boolean
}

type VizType = 'all' | 'bar' | 'line' | 'pie' | 'table' | 'number' | 'area'

const vizTypeConfig: Record<VizType, { label: string; icon: typeof BarChart3 }> = {
  all: { label: 'All', icon: Layers },
  bar: { label: 'Bar', icon: BarChart3 },
  line: { label: 'Line', icon: LineChart },
  pie: { label: 'Pie', icon: PieChart },
  table: { label: 'Table', icon: Table2 },
  number: { label: 'Number', icon: Hash },
  area: { label: 'Area', icon: TrendingUp },
}

export default function VisualizationPicker({
  isCollapsed,
  onToggleCollapse,
  isDraggingAny,
}: VisualizationPickerProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<VizType>('all')

  const { data: visualizations = [], isLoading } = useQuery({
    queryKey: ['visualizations'],
    queryFn: () => visualizationService.list(),
  })

  // Filter visualizations
  const filteredVisualizations = useMemo(() => {
    return visualizations.filter((viz: Visualization) => {
      const matchesSearch = viz.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesType = selectedType === 'all' || viz.visualization_type === selectedType
      return matchesSearch && matchesType
    })
  }, [visualizations, searchQuery, selectedType])

  // Get counts per type
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: visualizations.length }
    visualizations.forEach((viz: Visualization) => {
      const type = viz.visualization_type || 'other'
      counts[type] = (counts[type] || 0) + 1
    })
    return counts
  }, [visualizations])

  const typeFilters: VizType[] = ['all', 'bar', 'line', 'pie', 'table', 'number', 'area']

  // Don't render anything when collapsed (parent handles toggle button)
  if (isCollapsed) {
    return null
  }

  return (
    <div className="h-full w-80 bg-white border-l border-gray-200 shadow-xl flex flex-col">
      {/* Header */}
      <div className="shrink-0 px-4 py-4 border-b border-gray-100">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Widgets</h3>
            <p className="text-xs text-gray-500 mt-0.5">Drag to add to dashboard</p>
          </div>
          <button
            onClick={onToggleCollapse}
            className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search widgets..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-8 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Type Tabs */}
      <div className="shrink-0 px-4 py-3 border-b border-gray-100 bg-gray-50/50">
        <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
          {typeFilters.map((type) => {
            const config = vizTypeConfig[type]
            const Icon = config.icon
            const isActive = selectedType === type
            const count = typeCounts[type] || 0

            return (
              <button
                key={type}
                onClick={() => setSelectedType(type)}
                className={clsx(
                  'flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-all',
                  isActive
                    ? 'bg-white text-gray-900 shadow-sm border border-gray-200'
                    : 'text-gray-600 hover:text-gray-900 hover:bg-white/50'
                )}
              >
                <Icon className="w-3.5 h-3.5" />
                {config.label}
                {count > 0 && (
                  <span className={clsx(
                    'text-[10px] px-1.5 py-0.5 rounded-full',
                    isActive ? 'bg-gray-100 text-gray-600' : 'bg-gray-200/50 text-gray-500'
                  )}>
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Widget List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center h-full py-12">
            <Loader2 className="w-6 h-6 text-indigo-600 animate-spin mb-3" />
            <p className="text-sm text-gray-500">Loading widgets...</p>
          </div>
        ) : filteredVisualizations.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full px-6 py-12 text-center">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mb-3">
              <Search className="w-5 h-5 text-gray-400" />
            </div>
            <p className="text-sm font-medium text-gray-900 mb-1">No widgets found</p>
            <p className="text-xs text-gray-500">
              {searchQuery
                ? 'Try a different search term'
                : 'Create visualizations in Query Builder'}
            </p>
          </div>
        ) : (
          <div className="p-3 space-y-2">
            {filteredVisualizations.map((viz: Visualization) => (
              <DraggableVizCard
                key={viz.id}
                visualization={viz}
                isDragging={isDraggingAny}
              />
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="shrink-0 px-4 py-3 border-t border-gray-100 bg-gray-50/50">
        <p className="text-xs text-gray-500 text-center">
          {filteredVisualizations.length} widget{filteredVisualizations.length !== 1 ? 's' : ''} available
        </p>
      </div>
    </div>
  )
}
