import { useDraggable } from '@dnd-kit/core'
import {
  BarChart3,
  LineChart,
  PieChart,
  Table2,
  Hash,
  TrendingUp,
  GripVertical,
} from 'lucide-react'
import clsx from 'clsx'
import type { Visualization } from '../../types'

interface DraggableVizCardProps {
  visualization: Visualization
  isDragging?: boolean
}

const vizTypeConfig: Record<string, { icon: typeof BarChart3; color: string }> = {
  bar: { icon: BarChart3, color: 'text-indigo-600' },
  line: { icon: LineChart, color: 'text-blue-600' },
  pie: { icon: PieChart, color: 'text-amber-600' },
  table: { icon: Table2, color: 'text-emerald-600' },
  number: { icon: Hash, color: 'text-rose-600' },
  area: { icon: TrendingUp, color: 'text-violet-600' },
}

const defaultConfig = {
  icon: BarChart3,
  color: 'text-gray-600',
}

export default function DraggableVizCard({ visualization }: DraggableVizCardProps) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `viz-${visualization.id}`,
    data: {
      type: 'visualization',
      visualization,
    },
  })

  const vizType = visualization.visualization_type || 'bar'
  const config = vizTypeConfig[vizType] || defaultConfig
  const Icon = config.icon

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      className={clsx(
        'group relative bg-white rounded-lg border border-gray-200 p-3 cursor-grab active:cursor-grabbing transition-all duration-150',
        isDragging && 'opacity-40 scale-[0.98]',
        !isDragging && 'hover:border-gray-300 hover:shadow-sm'
      )}
    >
      <div className="flex items-center gap-3">
        {/* Icon */}
        <div className="shrink-0 w-9 h-9 bg-gray-50 rounded-lg flex items-center justify-center group-hover:bg-gray-100 transition-colors">
          <Icon className={clsx('w-4.5 h-4.5', config.color)} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-gray-900 truncate">
            {visualization.name}
          </h4>
          {visualization.description ? (
            <p className="text-xs text-gray-500 truncate mt-0.5">
              {visualization.description}
            </p>
          ) : (
            <p className="text-xs text-gray-400 mt-0.5 capitalize">
              {vizType} chart
            </p>
          )}
        </div>

        {/* Drag Handle */}
        <div className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
          <GripVertical className="w-4 h-4 text-gray-400" />
        </div>
      </div>
    </div>
  )
}

// Drag overlay card shown while dragging
export function DragOverlayCard({ visualization }: { visualization: Visualization }) {
  const vizType = visualization.visualization_type || 'bar'
  const config = vizTypeConfig[vizType] || defaultConfig
  const Icon = config.icon

  return (
    <div className="bg-white rounded-lg border-2 border-indigo-500 p-3 shadow-xl w-64 transform rotate-1">
      <div className="flex items-center gap-3">
        <div className="shrink-0 w-9 h-9 bg-indigo-50 rounded-lg flex items-center justify-center">
          <Icon className={clsx('w-4.5 h-4.5', config.color)} />
        </div>
        <div className="flex-1 min-w-0">
          <h4 className="text-sm font-medium text-gray-900 truncate">
            {visualization.name}
          </h4>
          <p className="text-xs text-gray-500 truncate mt-0.5 capitalize">
            {vizType} chart
          </p>
        </div>
      </div>

      {/* Drop indicator */}
      <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 px-2 py-0.5 bg-indigo-600 text-white text-[10px] font-medium rounded shadow">
        Drop to add
      </div>
    </div>
  )
}
