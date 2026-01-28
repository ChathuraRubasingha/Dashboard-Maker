import { forwardRef, useMemo } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { Responsive, WidthProvider } from 'react-grid-layout'
import { LayoutGrid, Plus } from 'lucide-react'
import clsx from 'clsx'
import DashboardCard from '../DashboardCard'
import type { Dashboard, GridLayout } from '../../types'
import type { DropPreview } from '../../hooks/useDashboardDragDrop'

import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

const ResponsiveGridLayout = WidthProvider(Responsive)

interface DashboardCanvasProps {
  dashboard: Dashboard
  layouts: { [breakpoint: string]: GridLayout[] }
  isEditing: boolean
  isOverCanvas?: boolean
  dropPreview?: DropPreview | null
  onLayoutChange: (currentLayout: GridLayout[], allLayouts: { [key: string]: GridLayout[] }) => void
  onRemoveCard: (cardId: number) => void
  onAddCardClick?: () => void
}

const DashboardCanvas = forwardRef<HTMLDivElement, DashboardCanvasProps>(
  (
    {
      dashboard,
      layouts,
      isEditing,
      dropPreview,
      onLayoutChange,
      onRemoveCard,
      onAddCardClick,
    },
    ref
  ) => {
    const { setNodeRef, isOver } = useDroppable({
      id: 'dashboard-canvas',
    })

    // Combine refs
    const combinedRef = (node: HTMLDivElement | null) => {
      setNodeRef(node)
      if (typeof ref === 'function') {
        ref(node)
      } else if (ref) {
        ref.current = node
      }
    }

    // Calculate drop preview grid position
    const dropPreviewStyle = useMemo(() => {
      if (!dropPreview || !isOver) return null

      const { position } = dropPreview
      const rowHeight = dashboard.layout_config?.row_height || 80
      const margin = dashboard.layout_config?.margin || [16, 16]

      return {
        top: `${position.y * (rowHeight + margin[1]) + 24}px`,
        left: `${(position.x / 12) * 100}%`,
        width: `${(position.w / 12) * 100}%`,
        height: `${position.h * (rowHeight + margin[1])}px`,
      }
    }, [dropPreview, isOver, dashboard.layout_config])

    const hasCards = dashboard.cards.length > 0

    return (
      <div
        ref={combinedRef}
        className={clsx(
          'min-h-[calc(100vh-6rem)] p-6 transition-colors duration-200 relative',
          isOver && isEditing && 'bg-indigo-50/50',
          !hasCards && isEditing && 'flex items-center justify-center'
        )}
        style={{ backgroundColor: isOver && isEditing ? undefined : (dashboard.background_color || '#f9fafb') }}
      >
        {/* Drop zone indicator */}
        {isOver && isEditing && (
          <div className="absolute inset-4 border-2 border-dashed border-indigo-300 rounded-xl pointer-events-none z-10" />
        )}

        {/* Drop preview ghost */}
        {dropPreview && isOver && isEditing && dropPreviewStyle && (
          <div
            className="absolute pointer-events-none z-20 p-2"
            style={{
              top: dropPreviewStyle.top,
              left: dropPreviewStyle.left,
              width: dropPreviewStyle.width,
              height: dropPreviewStyle.height,
            }}
          >
            <div className="w-full h-full bg-indigo-100 border-2 border-indigo-400 border-dashed rounded-xl flex items-center justify-center">
              <div className="flex items-center gap-2 text-indigo-600">
                <Plus className="w-5 h-5" />
                <span className="text-sm font-medium">Drop here</span>
              </div>
            </div>
          </div>
        )}

        {!hasCards ? (
          // Empty state
          <div className="flex flex-col items-center justify-center w-full max-w-md mx-auto text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mb-5">
              <LayoutGrid className="w-8 h-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {isEditing ? 'Add your first widget' : 'No widgets yet'}
            </h3>
            <p className="text-sm text-gray-500 mb-6 max-w-sm">
              {isEditing
                ? 'Drag widgets from the panel or click the button below to get started.'
                : 'Switch to edit mode to add visualizations to this dashboard.'}
            </p>
            {isEditing && onAddCardClick && (
              <button
                onClick={onAddCardClick}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add Widget
              </button>
            )}
          </div>
        ) : (
          // Grid layout with cards
          <ResponsiveGridLayout
            className="layout"
            layouts={layouts}
            breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480 }}
            cols={{ lg: 12, md: 10, sm: 6, xs: 4 }}
            rowHeight={dashboard.layout_config?.row_height || 80}
            margin={dashboard.layout_config?.margin || [16, 16]}
            containerPadding={dashboard.layout_config?.container_padding || [0, 0]}
            onLayoutChange={onLayoutChange}
            isDraggable={isEditing}
            isResizable={isEditing}
            draggableHandle=".drag-handle"
          >
            {dashboard.cards.map((card) => (
              <div key={String(card.id)} className="h-full">
                <DashboardCard
                  card={card}
                  isEditing={isEditing}
                  onRemove={() => onRemoveCard(card.id)}
                />
              </div>
            ))}
          </ResponsiveGridLayout>
        )}
      </div>
    )
  }
)

DashboardCanvas.displayName = 'DashboardCanvas'

export default DashboardCanvas
