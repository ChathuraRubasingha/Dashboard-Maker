import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { DndContext, DragOverlay, pointerWithin } from '@dnd-kit/core'
import {
  ArrowLeft,
  Save,
  Eye,
  Pencil,
  Share2,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  Layers,
  PanelRightOpen,
  PanelRightClose,
  Loader2,
  LayoutGrid,
} from 'lucide-react'
import clsx from 'clsx'
import { dashboardService } from '../services/dashboardService'
import { useDashboardStore } from '../store/dashboardStore'
import {
  DashboardCanvas,
  VisualizationPicker,
  DragOverlayCard,
} from '../components/Dashboard'
import AddCardModal from '../components/AddCardModal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import { useDashboardDragDrop, type GridPosition } from '../hooks/useDashboardDragDrop'
import type { GridLayout, DashboardCard as DashboardCardType } from '../types'

import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'

export default function DashboardBuilder() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const canvasRef = useRef<HTMLDivElement>(null)

  const {
    currentDashboard,
    setCurrentDashboard,
    isEditing,
    setEditing,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    layouts,
    setLayouts,
    addCard,
    addCardFromDrop,
    removeCard,
    rightPanelCollapsed,
    setRightPanelCollapsed,
    isDragging,
    draggedVisualization,
    setDragging,
  } = useDashboardStore()

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [removeCardTarget, setRemoveCardTarget] = useState<DashboardCardType | null>(null)

  const dashboardId = id ? parseInt(id, 10) : undefined

  // Check if we should start in edit mode from URL
  useEffect(() => {
    if (searchParams.get('edit') === 'true') {
      setEditing(true)
    }
  }, [searchParams, setEditing])

  // Fetch dashboard
  const { data: dashboard, isLoading } = useQuery({
    queryKey: ['dashboard', dashboardId],
    queryFn: () => dashboardService.get(dashboardId!),
    enabled: !!dashboardId,
  })

  useEffect(() => {
    if (dashboard) {
      setCurrentDashboard(dashboard)
    }
  }, [dashboard, setCurrentDashboard])

  // Handle fullscreen mode
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false)
      }
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [isFullscreen])

  // Add visualization card from drop
  const addVisualizationCardMutation = useMutation({
    mutationFn: (data: { dashboardId: number; visualizationId: number; position: GridPosition }) => {
      return dashboardService.addCard(data.dashboardId, {
        visualization_id: data.visualizationId,
        position_x: data.position.x,
        position_y: data.position.y,
        width: data.position.w,
        height: data.position.h,
      })
    },
    onSuccess: (card, variables) => {
      addCardFromDrop(card, variables.position)
      queryClient.invalidateQueries({ queryKey: ['dashboard', dashboardId] })
      toast.success('Widget added', 'Visualization added to dashboard')
    },
    onError: () => {
      toast.error('Failed to add widget', 'Please try again')
    },
  })

  // Add Metabase question card (from modal)
  const addMetabaseCardMutation = useMutation({
    mutationFn: (data: { dashboardId: number; questionId: number }) => {
      const cards = currentDashboard?.cards || []
      const maxY = cards.reduce((max, card) => Math.max(max, card.position_y + card.height), 0)
      return dashboardService.addCard(data.dashboardId, {
        metabase_question_id: data.questionId,
        position_x: 0,
        position_y: maxY,
        width: 4,
        height: 3,
      })
    },
    onSuccess: (card) => {
      addCard(card)
      queryClient.invalidateQueries({ queryKey: ['dashboard', dashboardId] })
    },
  })

  // Add local visualization card (from modal)
  const addVisualizationCardFromModalMutation = useMutation({
    mutationFn: (data: { dashboardId: number; visualizationId: number }) => {
      const cards = currentDashboard?.cards || []
      const maxY = cards.reduce((max, card) => Math.max(max, card.position_y + card.height), 0)
      return dashboardService.addCard(data.dashboardId, {
        visualization_id: data.visualizationId,
        position_x: 0,
        position_y: maxY,
        width: 6,
        height: 4,
      })
    },
    onSuccess: (card) => {
      addCard(card)
      queryClient.invalidateQueries({ queryKey: ['dashboard', dashboardId] })
    },
  })

  // Update cards mutation (for saving)
  const updateCardsMutation = useMutation({
    mutationFn: (data: { dashboardId: number; cards: { id: number; position_x: number; position_y: number; width: number; height: number }[] }) =>
      dashboardService.updateCardsBulk(data.dashboardId, data.cards),
    onSuccess: () => {
      setHasUnsavedChanges(false)
      queryClient.invalidateQueries({ queryKey: ['dashboard', dashboardId] })
      toast.success('Saved', 'Dashboard changes saved')
    },
    onError: () => {
      toast.error('Failed to save', 'Please try again')
    },
  })

  // Remove card mutation
  const removeCardMutation = useMutation({
    mutationFn: (data: { dashboardId: number; cardId: number }) =>
      dashboardService.removeCard(data.dashboardId, data.cardId),
    onSuccess: (_, variables) => {
      removeCard(variables.cardId)
      queryClient.invalidateQueries({ queryKey: ['dashboard', dashboardId] })
      toast.success('Removed', 'Widget removed from dashboard')
      setRemoveCardTarget(null)
    },
    onError: () => {
      toast.error('Failed to remove', 'Please try again')
    },
  })

  // Drag-drop handlers
  const handleAddCardFromDrop = useCallback(
    (visualizationId: number, position: GridPosition) => {
      if (dashboardId) {
        addVisualizationCardMutation.mutate({ dashboardId, visualizationId, position })
      }
    },
    [dashboardId, addVisualizationCardMutation]
  )

  const {
    dropPreview,
    handleDragStart,
    handleDragOver,
    handleDragEnd,
    handleDragCancel,
  } = useDashboardDragDrop({
    onAddCard: handleAddCardFromDrop,
    cols: 12,
    rowHeight: currentDashboard?.layout_config?.row_height || 80,
    containerRef: canvasRef,
  })

  // Custom drag start to track visualization
  const onDragStart = useCallback(
    (event: any) => {
      handleDragStart(event)
      const visualization = event.active.data.current?.visualization
      if (visualization) {
        setDragging(true, visualization)
      }
    },
    [handleDragStart, setDragging]
  )

  const onDragEnd = useCallback(
    (event: any) => {
      handleDragEnd(event)
      setDragging(false, null)
    },
    [handleDragEnd, setDragging]
  )

  const onDragCancel = useCallback(() => {
    handleDragCancel()
    setDragging(false, null)
  }, [handleDragCancel, setDragging])

  // Layout change handler
  const handleLayoutChange = useCallback(
    (currentLayout: GridLayout[], allLayouts: { [key: string]: GridLayout[] }) => {
      if (!isEditing) return

      setLayouts(allLayouts)

      if (currentDashboard && currentLayout.length > 0) {
        const updatedCards = currentDashboard.cards.map((card) => {
          const layout = currentLayout.find((l) => l.i === String(card.id))
          if (layout) {
            return {
              ...card,
              position_x: layout.x,
              position_y: layout.y,
              width: layout.w,
              height: layout.h,
            }
          }
          return card
        })

        const hasChanges = updatedCards.some((card, idx) => {
          const original = currentDashboard.cards[idx]
          return (
            card.position_x !== original.position_x ||
            card.position_y !== original.position_y ||
            card.width !== original.width ||
            card.height !== original.height
          )
        })

        if (hasChanges) {
          setCurrentDashboard({ ...currentDashboard, cards: updatedCards })
          setHasUnsavedChanges(true)
        }
      }
    },
    [isEditing, setLayouts, setHasUnsavedChanges, currentDashboard, setCurrentDashboard]
  )

  // Save handler
  const handleSave = async () => {
    if (!currentDashboard || !dashboardId) return

    setIsSaving(true)
    try {
      const lgLayout = layouts.lg || layouts.md || layouts.sm || layouts.xs || []

      const cardsToUpdate = currentDashboard.cards.map((card) => {
        const layout = lgLayout.find((l) => l.i === String(card.id))
        return {
          id: card.id,
          position_x: layout?.x ?? card.position_x,
          position_y: layout?.y ?? card.position_y,
          width: layout?.w ?? card.width,
          height: layout?.h ?? card.height,
        }
      })

      await updateCardsMutation.mutateAsync({ dashboardId, cards: cardsToUpdate })
    } catch (error) {
      console.error('Failed to save dashboard:', error)
    } finally {
      setIsSaving(false)
    }
  }

  // Modal handlers
  const handleAddMetabaseCard = (questionId: number) => {
    if (dashboardId) {
      addMetabaseCardMutation.mutate({ dashboardId, questionId })
    }
  }

  const handleAddVisualizationCard = (visualizationId: number) => {
    if (dashboardId) {
      addVisualizationCardFromModalMutation.mutate({ dashboardId, visualizationId })
    }
  }

  const handleRemoveCard = (cardId: number) => {
    const card = currentDashboard?.cards.find((c) => c.id === cardId)
    if (card) {
      setRemoveCardTarget(card)
    }
  }

  const confirmRemoveCard = () => {
    if (dashboardId && removeCardTarget) {
      removeCardMutation.mutate({ dashboardId, cardId: removeCardTarget.id })
    }
  }

  const handleShare = () => {
    navigator.clipboard.writeText(window.location.href)
    toast.success('Copied', 'Dashboard link copied to clipboard')
  }

  // Loading state
  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
          <p className="text-sm text-gray-500 font-medium">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  // Not found state
  if (!currentDashboard) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center max-w-sm">
          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <LayoutGrid className="w-8 h-8 text-gray-400" />
          </div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Dashboard not found</h2>
          <p className="text-gray-500 text-sm mb-6">
            This dashboard doesn't exist or has been removed.
          </p>
          <button
            onClick={() => navigate('/dashboards')}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white text-sm font-medium rounded-lg hover:bg-indigo-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboards
          </button>
        </div>
      </div>
    )
  }

  return (
    <DndContext
      collisionDetection={pointerWithin}
      onDragStart={onDragStart}
      onDragOver={handleDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <div
        className={clsx(
          'min-h-screen bg-gray-50',
          isFullscreen && 'fixed inset-0 z-50'
        )}
      >
        {/* Navigation Header */}
        <header className="sticky top-0 z-30 bg-white border-b border-gray-200">
          <div className="h-14 px-4 flex items-center justify-between">
            {/* Left: Back + Title */}
            <div className="flex items-center gap-3">
              {!isFullscreen && (
                <button
                  onClick={() => navigate('/dashboards')}
                  className="p-2 -ml-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
              )}

              <div className="flex items-center gap-3">
                <h1 className="text-base font-semibold text-gray-900 truncate max-w-[280px]">
                  {currentDashboard.name}
                </h1>

                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <Layers className="w-3.5 h-3.5" />
                  <span>{currentDashboard.cards.length} widgets</span>
                </div>

                {/* Unsaved indicator */}
                {hasUnsavedChanges && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-amber-50 text-amber-700 text-xs font-medium rounded-full border border-amber-200">
                    <span className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                    Unsaved
                  </span>
                )}
              </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1">
              {/* Edit/Preview Toggle */}
              <div className="flex items-center bg-gray-100 rounded-lg p-0.5 mr-2">
                <button
                  onClick={() => setEditing(false)}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors',
                    !isEditing
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  <Eye className="w-4 h-4" />
                  View
                </button>
                <button
                  onClick={() => setEditing(true)}
                  className={clsx(
                    'flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors',
                    isEditing
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-600 hover:text-gray-900'
                  )}
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>
              </div>

              {/* Save Button */}
              {isEditing && (
                <button
                  onClick={handleSave}
                  disabled={isSaving || !hasUnsavedChanges}
                  className={clsx(
                    'flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all mr-2',
                    hasUnsavedChanges
                      ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm'
                      : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  )}
                >
                  {isSaving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  Save
                </button>
              )}

              {/* Divider */}
              <div className="w-px h-6 bg-gray-200 mx-1" />

              {/* Fullscreen */}
              <button
                onClick={() => setIsFullscreen(!isFullscreen)}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-5 h-5" />
                ) : (
                  <Maximize2 className="w-5 h-5" />
                )}
              </button>

              {/* Share */}
              <button
                onClick={handleShare}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title="Share"
              >
                <Share2 className="w-5 h-5" />
              </button>

              {/* More */}
              <button
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title="More options"
              >
                <MoreHorizontal className="w-5 h-5" />
              </button>

              {/* Panel Toggle (only in edit mode) */}
              {isEditing && (
                <>
                  <div className="w-px h-6 bg-gray-200 mx-1" />
                  <button
                    onClick={() => setRightPanelCollapsed(!rightPanelCollapsed)}
                    className={clsx(
                      'flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors',
                      !rightPanelCollapsed
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                    )}
                    title={rightPanelCollapsed ? 'Show widgets panel' : 'Hide widgets panel'}
                  >
                    {rightPanelCollapsed ? (
                      <PanelRightOpen className="w-5 h-5" />
                    ) : (
                      <PanelRightClose className="w-5 h-5" />
                    )}
                    <span className="hidden sm:inline">Widgets</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Edit Mode Banner */}
          {isEditing && (
            <div className="h-9 px-4 flex items-center justify-center gap-2 bg-indigo-50 border-t border-indigo-100">
              <span className="text-xs font-medium text-indigo-700">
                Edit Mode
              </span>
              <span className="text-xs text-indigo-600">
                — Drag widgets to rearrange or add new ones from the panel
              </span>
            </div>
          )}
        </header>

        {/* Main Content - Fixed Canvas */}
        <main className="relative">
          {/* Dashboard Canvas - Always full width, never shifts */}
          <DashboardCanvas
            ref={canvasRef}
            dashboard={currentDashboard}
            layouts={layouts}
            isEditing={isEditing}
            dropPreview={dropPreview}
            onLayoutChange={handleLayoutChange}
            onRemoveCard={handleRemoveCard}
            onAddCardClick={() => setIsAddModalOpen(true)}
          />

          {/* Right Panel - Floating Overlay Drawer */}
          {isEditing && (
            <div
              className={clsx(
                'fixed top-[calc(3.5rem+2.25rem)] right-0 h-[calc(100vh-3.5rem-2.25rem)] z-40',
                'transition-transform duration-300 ease-out',
                rightPanelCollapsed ? 'translate-x-full' : 'translate-x-0'
              )}
            >
              <VisualizationPicker
                isCollapsed={rightPanelCollapsed}
                onToggleCollapse={() => setRightPanelCollapsed(!rightPanelCollapsed)}
                isDraggingAny={isDragging}
              />
            </div>
          )}
        </main>

        {/* Drag Overlay */}
        <DragOverlay>
          {isDragging && draggedVisualization && (
            <DragOverlayCard visualization={draggedVisualization} />
          )}
        </DragOverlay>

        {/* Add Card Modal */}
        <AddCardModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
          onAddMetabaseQuestion={handleAddMetabaseCard}
          onAddVisualization={handleAddVisualizationCard}
        />

        {/* Remove Card Confirmation */}
        <ConfirmDialog
          isOpen={removeCardTarget !== null}
          onClose={() => setRemoveCardTarget(null)}
          onConfirm={confirmRemoveCard}
          title="Remove widget?"
          message="This will remove the widget from your dashboard. The visualization will still be available to add later."
          confirmText="Remove"
          variant="warning"
          isLoading={removeCardMutation.isPending}
        />
      </div>
    </DndContext>
  )
}
