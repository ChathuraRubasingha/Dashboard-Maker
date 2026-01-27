import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Search,
  MoreVertical,
  Trash2,
  Archive,
  BarChart3,
  Table,
  LineChart,
  PieChart,
  AreaChart,
  ScatterChart,
  Radar,
  Filter as FilterIcon,
  Layers2,
  Eye,
  Lock,
  Filter,
  Grid3X3,
  List,
  ChevronDown,
  X,
  Sparkles,
  TrendingUp,
  Clock,
  ArchiveRestore,
  Edit3,
  Layers,
} from 'lucide-react'
import clsx from 'clsx'
import { visualizationService } from '../services/visualizationService'
import { DeleteConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import type { Visualization, VisualizationType } from '../types'

const VISUALIZATION_ICONS: Record<VisualizationType, React.ReactNode> = {
  table: <Table className="w-5 h-5" />,
  bar: <BarChart3 className="w-5 h-5" />,
  line: <LineChart className="w-5 h-5" />,
  area: <AreaChart className="w-5 h-5" />,
  pie: <PieChart className="w-5 h-5" />,
  scatter: <ScatterChart className="w-5 h-5" />,
  radar: <Radar className="w-5 h-5" />,
  funnel: <FilterIcon className="w-5 h-5" />,
  composed: <Layers2 className="w-5 h-5" />,
}

const VISUALIZATION_LABELS: Record<VisualizationType, string> = {
  table: 'Table',
  bar: 'Bar Chart',
  line: 'Line Chart',
  area: 'Area Chart',
  pie: 'Pie Chart',
  scatter: 'Scatter Plot',
  radar: 'Radar Chart',
  funnel: 'Funnel Chart',
  composed: 'Composed Chart',
}

const VISUALIZATION_COLORS: Record<VisualizationType, { bg: string; text: string; gradient: string }> = {
  table: { bg: 'bg-slate-100', text: 'text-slate-600', gradient: 'from-slate-400 to-slate-600' },
  bar: { bg: 'bg-blue-100', text: 'text-blue-600', gradient: 'from-blue-400 to-blue-600' },
  line: { bg: 'bg-emerald-100', text: 'text-emerald-600', gradient: 'from-emerald-400 to-emerald-600' },
  area: { bg: 'bg-purple-100', text: 'text-purple-600', gradient: 'from-purple-400 to-purple-600' },
  pie: { bg: 'bg-orange-100', text: 'text-orange-600', gradient: 'from-orange-400 to-orange-600' },
  scatter: { bg: 'bg-cyan-100', text: 'text-cyan-600', gradient: 'from-cyan-400 to-cyan-600' },
  radar: { bg: 'bg-indigo-100', text: 'text-indigo-600', gradient: 'from-indigo-400 to-indigo-600' },
  funnel: { bg: 'bg-rose-100', text: 'text-rose-600', gradient: 'from-rose-400 to-rose-600' },
  composed: { bg: 'bg-amber-100', text: 'text-amber-600', gradient: 'from-amber-400 to-amber-600' },
}

type SortOption = 'newest' | 'oldest' | 'name' | 'type'
type ViewMode = 'grid' | 'list'
type TypeFilter = 'all' | VisualizationType

export default function VisualizationList() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [sortBy, setSortBy] = useState<SortOption>('newest')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [showSortDropdown, setShowSortDropdown] = useState(false)
  const [showTypeDropdown, setShowTypeDropdown] = useState(false)

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Visualization | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const { data: visualizations = [], isLoading } = useQuery({
    queryKey: ['visualizations', showArchived],
    queryFn: () => visualizationService.list(showArchived),
  })

  const deleteMutation = useMutation({
    mutationFn: visualizationService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['visualizations'] })
      toast.success('Visualization deleted', 'The visualization has been permanently removed')
      setDeleteTarget(null)
      setIsDeleting(false)
    },
    onError: () => {
      toast.error('Failed to delete visualization', 'Please try again')
      setIsDeleting(false)
    },
  })

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      visualizationService.update(id, { is_archived: archived }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['visualizations'] })
      toast.success(
        variables.archived ? 'Visualization archived' : 'Visualization restored',
        variables.archived ? 'The visualization has been archived' : 'The visualization has been restored'
      )
    },
    onError: () => {
      toast.error('Operation failed', 'Please try again')
    },
  })

  // Delete confirmation handlers
  const handleDelete = (visualization: Visualization) => {
    setDeleteTarget(visualization)
    setMenuOpenId(null)
  }

  const confirmDelete = () => {
    if (deleteTarget) {
      setIsDeleting(true)
      deleteMutation.mutate(deleteTarget.id)
    }
  }

  // Filter and sort visualizations
  const filteredVisualizations = visualizations
    .filter((v) => v.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .filter((v) => typeFilter === 'all' || v.visualization_type === typeFilter)
    .sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        case 'oldest':
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        case 'name':
          return a.name.localeCompare(b.name)
        case 'type':
          return a.visualization_type.localeCompare(b.visualization_type)
        default:
          return 0
      }
    })

  // Separate active and archived
  const activeVisualizations = filteredVisualizations.filter((v) => !v.is_archived)
  const archivedVisualizations = filteredVisualizations.filter((v) => v.is_archived)

  // Stats
  const totalCount = visualizations.length
  const chartCount = visualizations.filter((v) => v.visualization_type !== 'table').length
  const tableCount = visualizations.filter((v) => v.visualization_type === 'table').length
  const archivedCount = visualizations.filter((v) => v.is_archived).length

  const sortOptions: { value: SortOption; label: string }[] = [
    { value: 'newest', label: 'Newest First' },
    { value: 'oldest', label: 'Oldest First' },
    { value: 'name', label: 'Name A-Z' },
    { value: 'type', label: 'Type' },
  ]

  const typeOptions: { value: TypeFilter; label: string }[] = [
    { value: 'all', label: 'All Types' },
    { value: 'table', label: 'Tables' },
    { value: 'bar', label: 'Bar Charts' },
    { value: 'line', label: 'Line Charts' },
    { value: 'area', label: 'Area Charts' },
    { value: 'pie', label: 'Pie Charts' },
    { value: 'scatter', label: 'Scatter Plots' },
    { value: 'radar', label: 'Radar Charts' },
    { value: 'funnel', label: 'Funnel Charts' },
    { value: 'composed', label: 'Composed Charts' },
  ]

  return (
    <div className="space-y-6">
      {/* Hero Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 rounded-2xl">
        <div className="absolute inset-0 bg-grid-white/10" />
        <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />
        <div className="absolute bottom-0 left-0 w-64 h-64 bg-teal-400/20 rounded-full blur-2xl translate-y-1/2 -translate-x-1/2" />

        <div className="relative px-6 py-8 sm:px-8 sm:py-10">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="p-2.5 bg-white/20 backdrop-blur-sm rounded-xl">
                  <BarChart3 className="w-6 h-6 text-white" />
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Visualizations</h1>
              </div>
              <p className="text-emerald-100 max-w-lg">
                Create, manage, and explore your data visualizations. Build charts and tables from your queries.
              </p>
            </div>
            <button
              onClick={() => navigate('/query-builder')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white text-emerald-600 font-medium rounded-xl hover:bg-emerald-50 transition-colors shadow-lg shadow-emerald-900/20"
            >
              <Plus className="w-5 h-5" />
              New Visualization
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
            <div className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-emerald-200 text-sm mb-1">
                <Layers className="w-4 h-4" />
                Total
              </div>
              <div className="text-2xl font-bold text-white">{totalCount}</div>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-emerald-200 text-sm mb-1">
                <BarChart3 className="w-4 h-4" />
                Charts
              </div>
              <div className="text-2xl font-bold text-white">{chartCount}</div>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-emerald-200 text-sm mb-1">
                <Table className="w-4 h-4" />
                Tables
              </div>
              <div className="text-2xl font-bold text-white">{tableCount}</div>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-xl px-4 py-3">
              <div className="flex items-center gap-2 text-emerald-200 text-sm mb-1">
                <Archive className="w-4 h-4" />
                Archived
              </div>
              <div className="text-2xl font-bold text-white">{archivedCount}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Search and Controls Bar */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search visualizations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent focus:bg-white transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 hover:bg-gray-200 rounded-full transition-colors"
              >
                <X className="w-4 h-4 text-gray-400" />
              </button>
            )}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Type Filter Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowTypeDropdown(!showTypeDropdown)
                  setShowSortDropdown(false)
                }}
                className={clsx(
                  'flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border',
                  typeFilter !== 'all'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                )}
              >
                <Filter className="w-4 h-4" />
                <span className="hidden sm:inline">
                  {typeOptions.find((o) => o.value === typeFilter)?.label}
                </span>
                <ChevronDown className="w-4 h-4" />
              </button>
              {showTypeDropdown && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowTypeDropdown(false)} />
                  <div className="absolute left-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1 z-20">
                    {typeOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setTypeFilter(option.value)
                          setShowTypeDropdown(false)
                        }}
                        className={clsx(
                          'w-full px-4 py-2 text-sm text-left transition-colors',
                          typeFilter === option.value
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'text-gray-700 hover:bg-gray-50'
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Sort Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowSortDropdown(!showSortDropdown)
                  setShowTypeDropdown(false)
                }}
                className="flex items-center gap-2 px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-600 hover:bg-gray-100 transition-colors"
              >
                <TrendingUp className="w-4 h-4" />
                <span className="hidden sm:inline">{sortOptions.find((o) => o.value === sortBy)?.label}</span>
                <ChevronDown className="w-4 h-4" />
              </button>
              {showSortDropdown && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setShowSortDropdown(false)} />
                  <div className="absolute right-0 mt-2 w-40 bg-white rounded-xl shadow-lg border border-gray-200 py-1 z-20">
                    {sortOptions.map((option) => (
                      <button
                        key={option.value}
                        onClick={() => {
                          setSortBy(option.value)
                          setShowSortDropdown(false)
                        }}
                        className={clsx(
                          'w-full px-4 py-2 text-sm text-left transition-colors',
                          sortBy === option.value
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'text-gray-700 hover:bg-gray-50'
                        )}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Archived Toggle */}
            <button
              onClick={() => setShowArchived(!showArchived)}
              className={clsx(
                'flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors border',
                showArchived
                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                  : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
              )}
            >
              <Archive className="w-4 h-4" />
              <span className="hidden sm:inline">Archived</span>
            </button>

            {/* Divider */}
            <div className="w-px h-8 bg-gray-200 hidden sm:block" />

            {/* View Mode Toggle */}
            <div className="flex items-center bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('grid')}
                className={clsx(
                  'p-2 rounded-md transition-colors',
                  viewMode === 'grid' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={clsx(
                  'p-2 rounded-md transition-colors',
                  viewMode === 'list' ? 'bg-white text-emerald-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <div className="flex flex-col items-center gap-4">
            <div className="w-12 h-12 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <p className="text-gray-500 text-sm">Loading visualizations...</p>
          </div>
        </div>
      ) : filteredVisualizations.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-200">
          <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <BarChart3 className="w-8 h-8 text-emerald-600" />
          </div>
          <h3 className="text-xl font-semibold text-gray-900 mb-2">No visualizations found</h3>
          <p className="text-gray-500 mb-6 max-w-sm mx-auto">
            {searchQuery || typeFilter !== 'all'
              ? 'Try adjusting your search or filters'
              : 'Create your first visualization using the Query Builder'}
          </p>
          {!searchQuery && typeFilter === 'all' && (
            <button
              onClick={() => navigate('/query-builder')}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 text-white font-medium rounded-xl hover:bg-emerald-700 transition-colors"
            >
              <Plus className="w-5 h-5" />
              Create Visualization
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {/* Active Visualizations */}
          {activeVisualizations.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Sparkles className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg font-semibold text-gray-900">
                  Active Visualizations
                </h2>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-medium rounded-full">
                  {activeVisualizations.length}
                </span>
              </div>

              {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {activeVisualizations.map((visualization) => (
                    <VisualizationCard
                      key={visualization.id}
                      visualization={visualization}
                      isMenuOpen={menuOpenId === visualization.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === visualization.id ? null : visualization.id)}
                      onDelete={() => handleDelete(visualization)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: visualization.id, archived: !visualization.is_archived })
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  {activeVisualizations.map((visualization, index) => (
                    <VisualizationListItem
                      key={visualization.id}
                      visualization={visualization}
                      isLast={index === activeVisualizations.length - 1}
                      isMenuOpen={menuOpenId === visualization.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === visualization.id ? null : visualization.id)}
                      onDelete={() => handleDelete(visualization)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: visualization.id, archived: !visualization.is_archived })
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Archived Visualizations */}
          {showArchived && archivedVisualizations.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Archive className="w-5 h-5 text-gray-400" />
                <h2 className="text-lg font-semibold text-gray-500">Archived</h2>
                <span className="px-2 py-0.5 bg-gray-100 text-gray-600 text-xs font-medium rounded-full">
                  {archivedVisualizations.length}
                </span>
              </div>

              {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {archivedVisualizations.map((visualization) => (
                    <VisualizationCard
                      key={visualization.id}
                      visualization={visualization}
                      isMenuOpen={menuOpenId === visualization.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === visualization.id ? null : visualization.id)}
                      onDelete={() => handleDelete(visualization)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: visualization.id, archived: !visualization.is_archived })
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              ) : (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden opacity-75">
                  {archivedVisualizations.map((visualization, index) => (
                    <VisualizationListItem
                      key={visualization.id}
                      visualization={visualization}
                      isLast={index === archivedVisualizations.length - 1}
                      isMenuOpen={menuOpenId === visualization.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === visualization.id ? null : visualization.id)}
                      onDelete={() => handleDelete(visualization)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: visualization.id, archived: !visualization.is_archived })
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        itemName={deleteTarget?.name}
        itemType="visualization"
        isLoading={isDeleting}
      />
    </div>
  )
}

// Visualization Preview Pattern - Enhanced with all chart types
function VisualizationPreview({ type }: { type: VisualizationType }) {
  switch (type) {
    case 'bar':
      return (
        <div className="flex items-end justify-center gap-2 h-full px-6 pb-4">
          {[45, 70, 50, 85, 60, 75, 55].map((height, i) => (
            <div
              key={i}
              className="w-4 rounded-t-sm bg-gradient-to-t from-blue-500 to-blue-400 shadow-sm"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      )
    case 'line':
      return (
        <svg className="w-full h-full p-4" viewBox="0 0 100 50" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient id="lineAreaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M5,40 L20,30 L35,35 L50,20 L65,25 L80,15 L95,22"
            fill="none"
            stroke="url(#lineGradient)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M5,40 L20,30 L35,35 L50,20 L65,25 L80,15 L95,22 L95,50 L5,50 Z"
            fill="url(#lineAreaGradient)"
          />
          {/* Data points */}
          {[[5,40], [20,30], [35,35], [50,20], [65,25], [80,15], [95,22]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill="#10b981" />
          ))}
        </svg>
      )
    case 'area':
      return (
        <svg className="w-full h-full p-4" viewBox="0 0 100 50" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="areaGradient1" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.1" />
            </linearGradient>
            <linearGradient id="areaGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#c084fc" stopOpacity="0.4" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <path
            d="M5,45 Q20,40 35,30 T65,25 T95,35 L95,50 L5,50 Z"
            fill="url(#areaGradient1)"
          />
          <path
            d="M5,40 Q20,35 35,38 T65,30 T95,28 L95,50 L5,50 Z"
            fill="url(#areaGradient2)"
          />
          <path d="M5,45 Q20,40 35,30 T65,25 T95,35" fill="none" stroke="#a855f7" strokeWidth="2" />
          <path d="M5,40 Q20,35 35,38 T65,30 T95,28" fill="none" stroke="#c084fc" strokeWidth="2" />
        </svg>
      )
    case 'pie':
      return (
        <div className="flex items-center justify-center h-full">
          <div className="w-20 h-20 rounded-full relative overflow-hidden shadow-lg">
            <div className="absolute inset-0" style={{
              background: 'conic-gradient(from 0deg, #fb923c 0deg 110deg, #f97316 110deg 200deg, #ea580c 200deg 280deg, #c2410c 280deg 360deg)'
            }} />
            <div className="absolute inset-4 bg-white rounded-full shadow-inner" />
          </div>
        </div>
      )
    case 'scatter':
      return (
        <svg className="w-full h-full p-4" viewBox="0 0 100 60" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="scatterGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#0891b2" />
            </linearGradient>
          </defs>
          {/* Grid lines */}
          <line x1="10" y1="50" x2="90" y2="50" stroke="#e5e7eb" strokeWidth="1" />
          <line x1="10" y1="50" x2="10" y2="10" stroke="#e5e7eb" strokeWidth="1" />
          {/* Scatter points */}
          {[[15,42], [25,35], [30,38], [40,28], [45,32], [55,22], [60,25], [70,18], [75,28], [85,15]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={4 + Math.random() * 2} fill="url(#scatterGradient)" opacity="0.8" />
          ))}
        </svg>
      )
    case 'radar':
      return (
        <svg className="w-full h-full p-3" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="radarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#6366f1" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#4f46e5" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          {/* Background hexagon */}
          {[0.33, 0.66, 1].map((scale, i) => (
            <polygon
              key={i}
              points="50,15 85,32.5 85,67.5 50,85 15,67.5 15,32.5"
              fill="none"
              stroke="#e5e7eb"
              strokeWidth="1"
              transform={`scale(${scale}) translate(${(1-scale)*50}, ${(1-scale)*50})`}
              style={{ transformOrigin: '50px 50px' }}
            />
          ))}
          {/* Data polygon */}
          <polygon
            points="50,22 78,38 72,68 50,78 28,60 32,35"
            fill="url(#radarGradient)"
            stroke="#6366f1"
            strokeWidth="2"
          />
          {/* Data points */}
          {[[50,22], [78,38], [72,68], [50,78], [28,60], [32,35]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill="#6366f1" />
          ))}
        </svg>
      )
    case 'funnel':
      return (
        <div className="flex flex-col items-center justify-center h-full px-6 py-3 gap-1">
          {[
            { width: '100%', color: 'from-rose-400 to-rose-500', label: '' },
            { width: '80%', color: 'from-rose-500 to-rose-600', label: '' },
            { width: '55%', color: 'from-rose-600 to-rose-700', label: '' },
            { width: '35%', color: 'from-rose-700 to-rose-800', label: '' },
          ].map((stage, i) => (
            <div
              key={i}
              className={`h-5 rounded-sm bg-gradient-to-r ${stage.color} shadow-sm transition-all`}
              style={{ width: stage.width }}
            />
          ))}
        </div>
      )
    case 'composed':
      return (
        <svg className="w-full h-full p-4" viewBox="0 0 100 50" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="composedBarGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          {/* Bars */}
          {[[12, 30], [28, 38], [44, 25], [60, 42], [76, 32]].map(([x, h], i) => (
            <rect key={i} x={x} y={50-h} width="10" height={h} fill="url(#composedBarGradient)" rx="2" />
          ))}
          {/* Line overlay */}
          <path
            d="M17,25 L33,18 L49,30 L65,12 L81,22"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[[17,25], [33,18], [49,30], [65,12], [81,22]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill="#ef4444" />
          ))}
        </svg>
      )
    case 'table':
      return (
        <div className="flex flex-col h-full px-4 py-3 justify-center">
          {/* Header row */}
          <div className="flex gap-2 mb-2">
            <div className="h-2.5 bg-slate-400 rounded w-1/4" />
            <div className="h-2.5 bg-slate-400 rounded w-1/3" />
            <div className="h-2.5 bg-slate-400 rounded w-1/4" />
          </div>
          {/* Data rows */}
          {[0.75, 0.85, 0.65, 0.9].map((opacity, i) => (
            <div key={i} className="flex gap-2 mb-1.5">
              <div className="h-2 bg-slate-200 rounded w-1/4" style={{ opacity }} />
              <div className="h-2 bg-slate-200 rounded w-1/3" style={{ opacity: opacity - 0.1 }} />
              <div className="h-2 bg-slate-200 rounded w-1/4" style={{ opacity: opacity - 0.2 }} />
            </div>
          ))}
        </div>
      )
    default:
      return (
        <div className="flex items-end justify-center gap-2 h-full px-6 pb-4">
          {[45, 70, 50, 85, 60].map((height, i) => (
            <div
              key={i}
              className="w-5 rounded-t bg-gradient-to-t from-gray-400 to-gray-300"
              style={{ height: `${height}%` }}
            />
          ))}
        </div>
      )
  }
}

function VisualizationCard({
  visualization,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
}: {
  visualization: Visualization
  isMenuOpen: boolean
  onMenuToggle: () => void
  onDelete: () => void
  onArchive: () => void
}) {
  const navigate = useNavigate()
  const colors = VISUALIZATION_COLORS[visualization.visualization_type] || VISUALIZATION_COLORS.bar

  const handleCardClick = () => {
    navigate(`/visualizations/${visualization.id}`)
  }

  return (
    <div
      onClick={handleCardClick}
      className={clsx(
        'group relative bg-white rounded-2xl border border-gray-200 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-100/50 transition-all duration-300 cursor-pointer overflow-hidden',
        visualization.is_archived && 'opacity-60'
      )}
    >
      {/* Preview Area - Increased height */}
      <div className={clsx('h-36 relative overflow-hidden', colors.bg)}>
        <VisualizationPreview type={visualization.visualization_type} />

        {/* Subtle pattern overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.8),transparent_70%)]" />

        {/* Status badges - top right */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {visualization.is_query_locked && (
            <span className="p-1.5 bg-white/90 backdrop-blur-sm rounded-lg shadow-sm" title="Query locked">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            </span>
          )}
          {visualization.is_archived && (
            <span className="p-1.5 bg-white/90 backdrop-blur-sm rounded-lg shadow-sm" title="Archived">
              <Archive className="w-3.5 h-3.5 text-gray-500" />
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        {/* Type badge */}
        <div className="mb-3">
          <span className={clsx(
            'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium',
            colors.bg, colors.text
          )}>
            {VISUALIZATION_ICONS[visualization.visualization_type]}
            {VISUALIZATION_LABELS[visualization.visualization_type]}
          </span>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 truncate group-hover:text-emerald-600 transition-colors">
              {visualization.name}
            </h3>
            {visualization.description ? (
              <p className="text-sm text-gray-500 mt-1.5 line-clamp-2">{visualization.description}</p>
            ) : (
              <p className="text-sm text-gray-400 mt-1.5 italic">No description</p>
            )}
          </div>

          {/* Menu */}
          <div className="relative shrink-0">
            <button
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                onMenuToggle()
              }}
              className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors opacity-0 group-hover:opacity-100"
            >
              <MoreVertical className="w-4 h-4 text-gray-400" />
            </button>

            {isMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onMenuToggle() }} />
                <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-50">
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      navigate(`/visualizations/${visualization.id}`)
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Eye className="w-4 h-4" />
                    View
                  </button>
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      navigate(`/visualizations/${visualization.id}/edit`)
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Edit3 className="w-4 h-4" />
                    Edit
                  </button>
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      onArchive()
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    {visualization.is_archived ? (
                      <>
                        <ArchiveRestore className="w-4 h-4" />
                        Restore
                      </>
                    ) : (
                      <>
                        <Archive className="w-4 h-4" />
                        Archive
                      </>
                    )}
                  </button>
                  <div className="border-t border-gray-100 my-1" />
                  <button
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      onDelete()
                    }}
                    className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Meta */}
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-gray-100">
          <span className="flex items-center gap-1.5 text-xs text-gray-400">
            <Clock className="w-3.5 h-3.5" />
            {new Date(visualization.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            })}
          </span>
          <span className="flex items-center gap-1 text-xs text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity">
            <Eye className="w-3.5 h-3.5" />
            View
          </span>
        </div>
      </div>
    </div>
  )
}

function VisualizationListItem({
  visualization,
  isLast,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
}: {
  visualization: Visualization
  isLast: boolean
  isMenuOpen: boolean
  onMenuToggle: () => void
  onDelete: () => void
  onArchive: () => void
}) {
  const navigate = useNavigate()
  const colors = VISUALIZATION_COLORS[visualization.visualization_type] || VISUALIZATION_COLORS.bar

  return (
    <div
      onClick={() => navigate(`/visualizations/${visualization.id}`)}
      className={clsx(
        'group flex items-center gap-4 p-4 hover:bg-gray-50 cursor-pointer transition-colors',
        !isLast && 'border-b border-gray-100'
      )}
    >
      {/* Icon */}
      <div className={clsx('p-3 rounded-xl shrink-0', colors.bg, colors.text)}>
        {VISUALIZATION_ICONS[visualization.visualization_type]}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-medium text-gray-900 truncate group-hover:text-emerald-600 transition-colors">
            {visualization.name}
          </h3>
          {visualization.is_query_locked && (
            <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          )}
        </div>
        {visualization.description && (
          <p className="text-sm text-gray-500 truncate mt-0.5">{visualization.description}</p>
        )}
      </div>

      {/* Type */}
      <div className="hidden sm:block">
        <span className={clsx(
          'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium',
          colors.bg, colors.text
        )}>
          {VISUALIZATION_LABELS[visualization.visualization_type]}
        </span>
      </div>

      {/* Date */}
      <div className="hidden md:block text-sm text-gray-400 shrink-0">
        {new Date(visualization.created_at).toLocaleDateString()}
      </div>

      {/* Menu */}
      <div className="relative shrink-0">
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onMenuToggle()
          }}
          className="p-2 rounded-lg hover:bg-gray-100 transition-colors"
        >
          <MoreVertical className="w-4 h-4 text-gray-400" />
        </button>

        {isMenuOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onMenuToggle() }} />
            <div className="absolute right-0 top-full mt-1 w-44 bg-white rounded-xl shadow-xl border border-gray-200 py-1 z-50">
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  navigate(`/visualizations/${visualization.id}`)
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Eye className="w-4 h-4" />
                View
              </button>
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  navigate(`/visualizations/${visualization.id}/edit`)
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                <Edit3 className="w-4 h-4" />
                Edit
              </button>
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onArchive()
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                {visualization.is_archived ? (
                  <>
                    <ArchiveRestore className="w-4 h-4" />
                    Restore
                  </>
                ) : (
                  <>
                    <Archive className="w-4 h-4" />
                    Archive
                  </>
                )}
              </button>
              <div className="border-t border-gray-100 my-1" />
              <button
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onDelete()
                }}
                className="flex items-center gap-2 w-full px-3 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
