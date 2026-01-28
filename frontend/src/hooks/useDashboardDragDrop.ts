import { useState, useCallback } from 'react'
import type { DragEndEvent, DragStartEvent, DragOverEvent } from '@dnd-kit/core'
import type { Visualization } from '../types'

export interface GridPosition {
  x: number
  y: number
  w: number
  h: number
}

export interface DropPreview {
  position: GridPosition
  visualizationId: number
}

interface UseDashboardDragDropOptions {
  onAddCard: (visualizationId: number, position: GridPosition) => void
  cols?: number
  rowHeight?: number
  containerRef?: React.RefObject<HTMLDivElement | null>
}

export function useDashboardDragDrop({
  onAddCard,
  cols = 12,
  rowHeight = 80,
  containerRef,
}: UseDashboardDragDropOptions) {
  const [isDragging, setIsDragging] = useState(false)
  const [draggedVisualization, setDraggedVisualization] = useState<Visualization | null>(null)
  const [dropPreview, setDropPreview] = useState<DropPreview | null>(null)
  const [isOverCanvas, setIsOverCanvas] = useState(false)

  // Calculate grid position from mouse coordinates
  const calculateGridPosition = useCallback(
    (clientX: number, clientY: number, canvasBounds: DOMRect): GridPosition => {
      const containerPadding = 24 // Match the padding in DashboardCanvas
      const margin = 12 // Match the margin in react-grid-layout

      // Calculate relative position within the canvas
      const relativeX = clientX - canvasBounds.left - containerPadding
      const relativeY = clientY - canvasBounds.top - containerPadding

      // Calculate column width (canvas width minus padding and margins)
      const availableWidth = canvasBounds.width - containerPadding * 2
      const colWidth = (availableWidth - margin * (cols - 1)) / cols

      // Snap to grid
      const x = Math.max(0, Math.min(cols - 6, Math.floor(relativeX / (colWidth + margin))))
      const y = Math.max(0, Math.floor(relativeY / (rowHeight + margin)))

      return {
        x,
        y,
        w: 6, // Default width (half of 12-column grid)
        h: 4, // Default height
      }
    },
    [cols, rowHeight]
  )

  const handleDragStart = useCallback((event: DragStartEvent) => {
    const { active } = event
    const data = active.data.current

    if (data?.type === 'visualization') {
      setIsDragging(true)
      setDraggedVisualization(data.visualization)
    }
  }, [])

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { over, active } = event

      if (over?.id === 'dashboard-canvas' && containerRef?.current) {
        setIsOverCanvas(true)

        // Get canvas bounds for position calculation
        const canvasBounds = containerRef.current.getBoundingClientRect()

        // Calculate position based on the pointer coordinates
        // The active.rect contains the dragged element's bounding box
        const pointerX = event.delta.x + (active.rect.current.translated?.left ?? 0) + (active.rect.current.initial?.width ?? 0) / 2
        const pointerY = event.delta.y + (active.rect.current.translated?.top ?? 0) + (active.rect.current.initial?.height ?? 0) / 2

        const position = calculateGridPosition(pointerX, pointerY, canvasBounds)

        const visualization = active.data.current?.visualization
        if (visualization) {
          setDropPreview({
            position,
            visualizationId: visualization.id,
          })
        }
      } else {
        setIsOverCanvas(false)
        setDropPreview(null)
      }
    },
    [containerRef, calculateGridPosition]
  )

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { over, active } = event

      if (over?.id === 'dashboard-canvas' && dropPreview) {
        const visualization = active.data.current?.visualization
        if (visualization) {
          onAddCard(visualization.id, dropPreview.position)
        }
      }

      // Reset state
      setIsDragging(false)
      setDraggedVisualization(null)
      setDropPreview(null)
      setIsOverCanvas(false)
    },
    [dropPreview, onAddCard]
  )

  const handleDragCancel = useCallback(() => {
    setIsDragging(false)
    setDraggedVisualization(null)
    setDropPreview(null)
    setIsOverCanvas(false)
  }, [])

  return {
    // State
    isDragging,
    draggedVisualization,
    dropPreview,
    isOverCanvas,

    // Handlers
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
  }
}
