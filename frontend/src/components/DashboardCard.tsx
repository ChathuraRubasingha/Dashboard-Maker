import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { MoreVertical, Maximize2, Minimize2, RefreshCw, Trash2, ExternalLink, GripHorizontal } from 'lucide-react'
import clsx from 'clsx'
import type { DashboardCard as DashboardCardType, QueryResult, VisualizationType } from '../types'
import { metabaseService } from '../services/metabaseService'
import { visualizationService } from '../services/visualizationService'
import ChartRenderer from './ChartRenderer'

interface Props {
  card: DashboardCardType
  isEditing: boolean
  onRemove?: () => void
  onSettings?: () => void
}

export default function DashboardCard({ card, isEditing, onRemove }: Props) {
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<QueryResult | null>(null)
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  // For local visualizations
  const [visualization, setVisualization] = useState<any>(null)
  const [viewType, setViewType] = useState<VisualizationType>('table')
  const [customColors, setCustomColors] = useState<string[]>([
    '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
    '#f97316', '#eab308', '#22c55e', '#14b8a6'
  ])

  // Determine if this card uses a local visualization or Metabase question
  const isLocalVisualization = !!card.visualization_id
  const isMetabaseQuestion = !!card.metabase_question_id

  // Fetch data for the card
  const fetchData = useCallback(async () => {
    setIsLoading(true)
    setError(null)

    try {
      if (isLocalVisualization && card.visualization_id) {
        // Fetch local visualization
        const viz = await visualizationService.get(card.visualization_id)
        setVisualization(viz)
        setViewType(viz.visualization_type)

        // Set custom colors from customization
        if (viz.customization?.custom_colors) {
          setCustomColors(viz.customization.custom_colors)
        }

        // Execute the visualization's query
        let result: QueryResult

        if (viz.query_type === 'mbql' && viz.mbql_query) {
          const storedQuery = viz.mbql_query as unknown as {
            database?: number
            type?: string
            query?: object
          }

          if (storedQuery.database && storedQuery.query) {
            result = await metabaseService.executeQuery({
              database: storedQuery.database,
              type: 'query',
              query: storedQuery.query as any,
            })
          } else {
            result = await metabaseService.executeQuery({
              database: viz.database_id!,
              type: 'query',
              query: viz.mbql_query,
            })
          }
        } else if (viz.query_type === 'native' && viz.native_query) {
          result = await metabaseService.executeNativeQuery(
            viz.database_id!,
            viz.native_query
          )
        } else {
          throw new Error('Invalid query configuration')
        }

        setData(result)
      } else if (isMetabaseQuestion && card.metabase_question_id) {
        // Fetch Metabase question
        const result = await metabaseService.executeQuestion(card.metabase_question_id)
        setData(result)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data')
      console.error('Error fetching card data:', err)
    } finally {
      setIsLoading(false)
    }
  }, [card.visualization_id, card.metabase_question_id, isLocalVisualization, isMetabaseQuestion])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const handleNavigate = () => {
    if (isLocalVisualization && card.visualization_id) {
      navigate(`/visualizations/${card.visualization_id}`)
    }
  }

  // Get display title
  const getTitle = () => {
    if (card.title_override) return card.title_override
    if (visualization) return visualization.name
    if (card.metabase_question_id) return `Question ${card.metabase_question_id}`
    return 'Untitled'
  }

  // Customization from visualization
  const customization = visualization?.customization || {}

  // Fullscreen modal
  if (isFullscreen) {
    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-8">
        <div className="bg-white rounded-xl w-full h-full max-w-6xl max-h-[90vh] flex flex-col shadow-2xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
            <div>
              <h2 className="text-base font-semibold text-gray-900">{getTitle()}</h2>
              {visualization?.description && (
                <p className="text-sm text-gray-500 mt-0.5">{visualization.description}</p>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={fetchData}
                disabled={isLoading}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title="Refresh"
              >
                <RefreshCw className={clsx('w-4 h-4', isLoading && 'animate-spin')} />
              </button>
              <button
                onClick={() => setIsFullscreen(false)}
                className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                title="Exit fullscreen"
              >
                <Minimize2 className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 p-5 overflow-hidden">
            {data && (
              <ChartRenderer
                type={viewType}
                data={data}
                colors={customColors}
                showLegend={customization.show_legend !== false}
                showGrid={customization.show_grid !== false}
                xAxisLabel={customization.x_axis_label || undefined}
                yAxisLabel={customization.y_axis_label || undefined}
                customLabels={customization.custom_labels || {}}
              />
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Header */}
      {card.show_title && (
        <div className={clsx(
          "flex items-center justify-between h-11 px-4 border-b border-gray-100 shrink-0",
          isEditing && "drag-handle cursor-move"
        )}>
          <h3 className="text-sm font-medium text-gray-900 truncate flex-1 pr-2">
            {getTitle()}
          </h3>
          <div
            className="relative flex items-center gap-0.5 shrink-0"
            onMouseDown={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <button
              onClick={(e) => {
                e.stopPropagation()
                e.preventDefault()
                fetchData()
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
              title="Refresh"
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', isLoading && 'animate-spin')} />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation()
                e.preventDefault()
                setIsMenuOpen(!isMenuOpen)
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
            >
              <MoreVertical className="w-3.5 h-3.5" />
            </button>

            {/* Dropdown menu */}
            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0"
                  style={{ zIndex: 9998 }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setIsMenuOpen(false)
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                />
                <div
                  className="absolute right-0 top-full mt-1 w-40 bg-white rounded-lg shadow-lg border border-gray-200 py-1"
                  style={{ zIndex: 9999 }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setIsFullscreen(true)
                      setIsMenuOpen(false)
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    Fullscreen
                  </button>
                  {isLocalVisualization && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleNavigate()
                        setIsMenuOpen(false)
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      View Details
                    </button>
                  )}
                  {isEditing && (
                    <>
                      <div className="h-px bg-gray-100 my-1" />
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemove?.()
                          setIsMenuOpen(false)
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Drag handle when title is hidden */}
      {!card.show_title && isEditing && (
        <div className="drag-handle h-7 bg-gray-50 border-b border-gray-100 cursor-move flex items-center justify-center hover:bg-gray-100 transition-colors shrink-0">
          <GripHorizontal className="w-4 h-4 text-gray-400" />
        </div>
      )}

      {/* Content */}
      <div className="flex-1 p-4 overflow-auto min-h-0">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center h-full text-center px-4">
            <p className="text-sm text-red-600 mb-2">{error}</p>
            <button
              onClick={fetchData}
              className="text-sm text-indigo-600 hover:text-indigo-700 font-medium"
            >
              Try again
            </button>
          </div>
        ) : data ? (
          <ChartRenderer
            type={viewType}
            data={data}
            colors={customColors}
            showLegend={customization.show_legend !== false}
            showGrid={customization.show_grid !== false}
            xAxisLabel={customization.x_axis_label || undefined}
            yAxisLabel={customization.y_axis_label || undefined}
            customLabels={customization.custom_labels || {}}
          />
        ) : (
          <div className="flex items-center justify-center h-full">
            <p className="text-sm text-gray-500">No data</p>
          </div>
        )}
      </div>
    </div>
  )
}
