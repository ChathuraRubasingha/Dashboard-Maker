import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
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
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  ArchiveRestore,
  Edit3,
  Layers,
} from 'lucide-react'
import clsx from 'clsx'
import { visualizationService } from '../services/visualizationService'
import { DeleteConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import {
  ListPageLayout,
  ListPageToolbar,
  ListPageSkeleton,
  type ViewMode,
  type SortOption,
} from '../components/composite/ListPageLayout'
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

type TypeFilter = 'all' | VisualizationType

export default function VisualizationList() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [sortBy, setSortBy] = useState<SortOption>('updated')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all')
  const [showTypeDropdown, setShowTypeDropdown] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const ITEMS_PER_PAGE = 24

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
  const { activeVisualizations, archivedVisualizations, totalActivePages, totalActive } = useMemo(() => {
    const filtered = visualizations
      .filter((v) => v.name.toLowerCase().includes(searchQuery.toLowerCase()))
      .filter((v) => typeFilter === 'all' || v.visualization_type === typeFilter)
      .sort((a, b) => {
        switch (sortBy) {
          case 'created':
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          case 'name':
            return a.name.localeCompare(b.name)
          case 'updated':
          default:
            return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
        }
      })

    const active = filtered.filter((v) => !v.is_archived)
    const archived = filtered.filter((v) => v.is_archived)

    // Pagination for active visualizations
    const totalPages = Math.ceil(active.length / ITEMS_PER_PAGE)
    const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
    const paginatedActive = active.slice(startIndex, startIndex + ITEMS_PER_PAGE)

    return {
      activeVisualizations: paginatedActive,
      archivedVisualizations: archived,
      totalActivePages: totalPages,
      totalActive: active.length,
    }
  }, [visualizations, searchQuery, sortBy, typeFilter, currentPage])

  // Reset to page 1 when filters change
  const handleSearchChange = (value: string) => {
    setSearchQuery(value)
    setCurrentPage(1)
  }

  const handleTypeFilterChange = (value: TypeFilter) => {
    setTypeFilter(value)
    setCurrentPage(1)
  }

  const handleSortChange = (value: SortOption) => {
    setSortBy(value)
    setCurrentPage(1)
  }

  // Stats
  const stats = [
    {
      label: 'Total',
      value: visualizations.length,
      icon: <Layers className="w-5 h-5" />,
      color: 'emerald' as const,
    },
    {
      label: 'Charts',
      value: visualizations.filter((v) => v.visualization_type !== 'table').length,
      icon: <BarChart3 className="w-5 h-5" />,
      color: 'teal' as const,
    },
    {
      label: 'Tables',
      value: visualizations.filter((v) => v.visualization_type === 'table').length,
      icon: <Table className="w-5 h-5" />,
      color: 'violet' as const,
    },
    {
      label: 'Archived',
      value: visualizations.filter((v) => v.is_archived).length,
      icon: <Archive className="w-5 h-5" />,
      color: 'amber' as const,
    },
  ]

  const sortOptions = [
    { value: 'updated' as const, label: 'Last modified', icon: Clock },
    { value: 'created' as const, label: 'Date created', icon: Clock },
    { value: 'name' as const, label: 'Name', icon: BarChart3 },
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

  // Extra controls: Type filter and Archive toggle
  const extraControls = (
    <div className="flex items-center gap-2">
      {/* Type Filter Dropdown */}
      <div className="relative">
        <button
          onClick={() => setShowTypeDropdown(!showTypeDropdown)}
          className={clsx(
            'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all shadow-sm border',
            typeFilter !== 'all'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          )}
        >
          <Filter className="w-4 h-4" />
          <span>{typeOptions.find((o) => o.value === typeFilter)?.label}</span>
          <ChevronDown className={clsx('w-4 h-4 transition-transform', showTypeDropdown && 'rotate-180')} />
        </button>
        {showTypeDropdown && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setShowTypeDropdown(false)} />
            <div className="absolute left-0 top-full mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1 z-50">
              {typeOptions.map((option) => (
                <button
                  key={option.value}
                  onClick={() => {
                    handleTypeFilterChange(option.value)
                    setShowTypeDropdown(false)
                  }}
                  className={clsx(
                    'w-full px-4 py-2.5 text-sm text-left transition-colors',
                    typeFilter === option.value
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-slate-600 hover:bg-slate-50'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Archive Toggle */}
      <button
        onClick={() => setShowArchived(!showArchived)}
        className={clsx(
          'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all shadow-sm border',
          showArchived
            ? 'bg-amber-100 text-amber-700 border-amber-200'
            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
        )}
      >
        <Archive className="w-4 h-4" />
        {showArchived ? 'Showing Archived' : 'Show Archived'}
      </button>
    </div>
  )

  return (
    <ListPageLayout
      theme="visualizations"
      title="Visualizations"
      description="Create, manage, and explore your data visualizations. Build charts and tables from your queries."
      icon={<BarChart3 className="w-6 h-6" />}
      primaryAction={{
        label: 'New Visualization',
        icon: <Plus className="w-5 h-5" />,
        onClick: () => navigate('/query-builder'),
      }}
      stats={stats}
      toolbar={
        <ListPageToolbar
          searchValue={searchQuery}
          onSearchChange={handleSearchChange}
          searchPlaceholder="Search visualizations..."
          sortValue={sortBy}
          onSortChange={handleSortChange}
          sortOptions={sortOptions}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          focusColor="emerald"
          extraControls={extraControls}
        />
      }
    >
      {/* Content */}
      {isLoading ? (
        <ListPageSkeleton viewMode={viewMode} count={8} />
      ) : activeVisualizations.length === 0 && archivedVisualizations.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20">
          <div className="w-24 h-24 bg-gradient-to-br from-slate-100 to-slate-200 rounded-3xl flex items-center justify-center mb-6">
            <BarChart3 className="w-12 h-12 text-slate-400" />
          </div>
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            {searchQuery || typeFilter !== 'all' ? 'No visualizations found' : 'No visualizations yet'}
          </h3>
          <p className="text-slate-500 mb-6 text-center max-w-md">
            {searchQuery || typeFilter !== 'all'
              ? 'Try adjusting your search or filters'
              : 'Create your first visualization using the Query Builder'}
          </p>
          {!searchQuery && typeFilter === 'all' && (
            <button
              onClick={() => navigate('/query-builder')}
              className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl shadow-lg shadow-emerald-500/25 hover:shadow-emerald-500/40 transition-all"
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
            <>
              <div
                className={clsx(
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
                    : 'space-y-3'
                )}
              >
                {activeVisualizations.map((visualization) => (
                  <VisualizationCard
                    key={visualization.id}
                    visualization={visualization}
                    viewMode={viewMode}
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

              {/* Pagination */}
              {totalActivePages > 1 && (
                <div className="flex items-center justify-between mt-6 pt-6 border-t border-slate-200">
                  <div className="text-sm text-slate-500">
                    Showing {((currentPage - 1) * ITEMS_PER_PAGE) + 1} - {Math.min(currentPage * ITEMS_PER_PAGE, totalActive)} of {totalActive} visualizations
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className={clsx(
                        'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-all',
                        currentPage === 1
                          ? 'text-slate-300 cursor-not-allowed'
                          : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous
                    </button>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalActivePages }, (_, i) => i + 1)
                        .filter(page => {
                          // Show first, last, current, and adjacent pages
                          if (page === 1 || page === totalActivePages) return true
                          if (Math.abs(page - currentPage) <= 1) return true
                          return false
                        })
                        .map((page, idx, arr) => {
                          // Add ellipsis
                          const prevPage = arr[idx - 1]
                          const showEllipsis = prevPage && page - prevPage > 1
                          return (
                            <span key={page} className="flex items-center">
                              {showEllipsis && <span className="px-2 text-slate-400">...</span>}
                              <button
                                onClick={() => setCurrentPage(page)}
                                className={clsx(
                                  'w-9 h-9 rounded-lg text-sm font-medium transition-all',
                                  currentPage === page
                                    ? 'bg-emerald-500 text-white shadow-lg shadow-emerald-500/25'
                                    : 'text-slate-600 hover:bg-slate-100'
                                )}
                              >
                                {page}
                              </button>
                            </span>
                          )
                        })}
                    </div>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalActivePages, p + 1))}
                      disabled={currentPage === totalActivePages}
                      className={clsx(
                        'flex items-center gap-1 px-3 py-2 rounded-lg text-sm font-medium transition-all',
                        currentPage === totalActivePages
                          ? 'text-slate-300 cursor-not-allowed'
                          : 'text-slate-600 hover:bg-slate-100'
                      )}
                    >
                      Next
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Archived Visualizations */}
          {showArchived && archivedVisualizations.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <Archive className="w-5 h-5 text-slate-400" />
                <h2 className="text-lg font-semibold text-slate-700">Archived</h2>
                <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
                  {archivedVisualizations.length}
                </span>
              </div>
              <div
                className={clsx(
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
                    : 'space-y-3',
                  'opacity-75'
                )}
              >
                {archivedVisualizations.map((visualization) => (
                  <VisualizationCard
                    key={visualization.id}
                    visualization={visualization}
                    viewMode={viewMode}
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
    </ListPageLayout>
  )
}

// Visualization Preview Pattern - Enhanced with all chart types
function VisualizationPreview({ type }: { type: VisualizationType }) {
  switch (type) {
    case 'bar':
      return (
        <div className="relative h-full px-4 py-3">
          {/* Y-axis labels */}
          <div className="absolute left-2 top-3 bottom-4 flex flex-col justify-between text-[6px] text-slate-400">
            <span>100</span>
            <span>50</span>
            <span>0</span>
          </div>
          {/* Grid lines */}
          <div className="absolute left-6 right-3 top-3 bottom-4 flex flex-col justify-between">
            {[0, 1, 2].map((i) => (
              <div key={i} className="border-t border-slate-200/60" />
            ))}
          </div>
          {/* Bars */}
          <div className="flex items-end justify-around gap-1.5 h-full pl-5 pr-2 pb-1 pt-3">
            {[
              { h: 45, color: 'from-blue-400 to-blue-500' },
              { h: 72, color: 'from-blue-500 to-blue-600' },
              { h: 58, color: 'from-blue-400 to-blue-500' },
              { h: 88, color: 'from-blue-500 to-blue-600' },
              { h: 65, color: 'from-blue-400 to-blue-500' },
              { h: 78, color: 'from-blue-500 to-blue-600' },
              { h: 52, color: 'from-blue-400 to-blue-500' },
            ].map((bar, i) => (
              <div
                key={i}
                className={`w-3 rounded-t bg-gradient-to-t ${bar.color} shadow-sm`}
                style={{ height: `${bar.h}%` }}
              />
            ))}
          </div>
        </div>
      )
    case 'line':
      return (
        <svg className="w-full h-full p-2" viewBox="0 0 110 60" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#10b981" />
            </linearGradient>
            <linearGradient id="lineAreaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
          </defs>
          {/* Y-axis labels */}
          <text x="8" y="12" fontSize="5" fill="#94a3b8" textAnchor="end">100</text>
          <text x="8" y="32" fontSize="5" fill="#94a3b8" textAnchor="end">50</text>
          <text x="8" y="52" fontSize="5" fill="#94a3b8" textAnchor="end">0</text>
          {/* Grid lines */}
          {[10, 30, 50].map((y) => (
            <line key={y} x1="12" y1={y} x2="105" y2={y} stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
          ))}
          {/* Axis */}
          <line x1="12" y1="50" x2="105" y2="50" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="12" y1="10" x2="12" y2="50" stroke="#cbd5e1" strokeWidth="1" />
          {/* Area fill */}
          <path
            d="M15,42 L28,32 L42,36 L55,22 L68,26 L82,16 L95,20 L95,50 L15,50 Z"
            fill="url(#lineAreaGradient)"
          />
          {/* Line */}
          <path
            d="M15,42 L28,32 L42,36 L55,22 L68,26 L82,16 L95,20"
            fill="none"
            stroke="url(#lineGradient)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Data points */}
          {[[15,42], [28,32], [42,36], [55,22], [68,26], [82,16], [95,20]].map(([x, y], i) => (
            <g key={i}>
              <circle cx={x} cy={y} r="4" fill="white" stroke="#10b981" strokeWidth="1.5" />
            </g>
          ))}
        </svg>
      )
    case 'area':
      return (
        <svg className="w-full h-full p-2" viewBox="0 0 110 60" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="areaGradient1" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#a855f7" stopOpacity="0.5" />
              <stop offset="100%" stopColor="#a855f7" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="areaGradient2" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#c084fc" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#c084fc" stopOpacity="0.02" />
            </linearGradient>
          </defs>
          {/* Grid */}
          {[15, 30, 45].map((y) => (
            <line key={y} x1="12" y1={y} x2="105" y2={y} stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
          ))}
          {/* Axis */}
          <line x1="12" y1="52" x2="105" y2="52" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="12" y1="10" x2="12" y2="52" stroke="#cbd5e1" strokeWidth="1" />
          {/* Area 1 (back) */}
          <path d="M15,48 Q28,42 42,32 T68,28 T95,38 L95,52 L15,52 Z" fill="url(#areaGradient1)" />
          <path d="M15,48 Q28,42 42,32 T68,28 T95,38" fill="none" stroke="#a855f7" strokeWidth="2" />
          {/* Area 2 (front) */}
          <path d="M15,42 Q28,38 42,40 T68,32 T95,30 L95,52 L15,52 Z" fill="url(#areaGradient2)" />
          <path d="M15,42 Q28,38 42,40 T68,32 T95,30" fill="none" stroke="#c084fc" strokeWidth="2" />
          {/* Legend */}
          <rect x="75" y="8" width="6" height="3" rx="1" fill="#a855f7" />
          <rect x="75" y="14" width="6" height="3" rx="1" fill="#c084fc" />
          <line x1="84" y1="9.5" x2="98" y2="9.5" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="84" y1="15.5" x2="94" y2="15.5" stroke="#e2e8f0" strokeWidth="2" />
        </svg>
      )
    case 'pie':
      return (
        <div className="flex items-center justify-center h-full gap-3 px-4">
          {/* Pie chart */}
          <div className="w-[72px] h-[72px] rounded-full relative overflow-hidden shadow-lg flex-shrink-0">
            <div className="absolute inset-0" style={{
              background: 'conic-gradient(from -45deg, #fb923c 0deg 95deg, #f97316 95deg 180deg, #fdba74 180deg 250deg, #ea580c 250deg 320deg, #fed7aa 320deg 360deg)'
            }} />
            <div className="absolute inset-[14px] bg-white rounded-full shadow-inner" />
            {/* Center text */}
            <div className="absolute inset-0 flex items-center justify-center">
              <span className="text-[8px] font-bold text-slate-600">100%</span>
            </div>
          </div>
          {/* Legend */}
          <div className="flex flex-col gap-1">
            {[
              { color: 'bg-orange-400', label: '26%' },
              { color: 'bg-orange-500', label: '24%' },
              { color: 'bg-orange-300', label: '19%' },
              { color: 'bg-orange-600', label: '20%' },
              { color: 'bg-orange-200', label: '11%' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className={`w-2 h-2 rounded-sm ${item.color}`} />
                <div className="h-1.5 w-6 bg-slate-200 rounded" />
                <span className="text-[7px] text-slate-500 font-medium">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      )
    case 'scatter':
      return (
        <svg className="w-full h-full p-2" viewBox="0 0 110 65" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="scatterGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#0891b2" />
            </linearGradient>
          </defs>
          {/* Grid */}
          {[15, 30, 45].map((y) => (
            <line key={y} x1="15" y1={y} x2="100" y2={y} stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
          ))}
          {[30, 50, 70, 90].map((x) => (
            <line key={x} x1={x} y1="10" x2={x} y2="55" stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
          ))}
          {/* Axes */}
          <line x1="15" y1="55" x2="100" y2="55" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="15" y1="10" x2="15" y2="55" stroke="#cbd5e1" strokeWidth="1" />
          {/* Trend line */}
          <line x1="20" y1="48" x2="95" y2="18" stroke="#06b6d4" strokeWidth="1" strokeOpacity="0.4" strokeDasharray="3,2" />
          {/* Data points with varying sizes */}
          {[
            [22, 46, 3.5], [28, 40, 4], [35, 42, 3], [42, 35, 5], [48, 38, 3.5],
            [55, 30, 4.5], [62, 32, 3], [68, 26, 5], [75, 28, 4], [82, 22, 3.5],
            [88, 20, 4.5], [94, 18, 3], [38, 28, 4], [72, 35, 3.5], [58, 24, 4]
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} fill="url(#scatterGradient)" opacity="0.75" />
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
          <polygon points="50,22 78,38 72,68 50,78 28,60 32,35" fill="url(#radarGradient)" stroke="#6366f1" strokeWidth="2" />
          {[[50,22], [78,38], [72,68], [50,78], [28,60], [32,35]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3" fill="#6366f1" />
          ))}
        </svg>
      )
    case 'funnel':
      return (
        <div className="flex items-center justify-center h-full px-3 gap-2">
          {/* Funnel stages */}
          <div className="flex flex-col items-center gap-0.5 flex-1">
            {[
              { width: '100%', color: 'from-rose-400 to-rose-500', value: '2,450' },
              { width: '78%', color: 'from-rose-500 to-rose-600', value: '1,890' },
              { width: '52%', color: 'from-rose-600 to-rose-700', value: '1,280' },
              { width: '32%', color: 'from-rose-700 to-rose-800', value: '780' },
            ].map((stage, i) => (
              <div key={i} className="flex items-center w-full gap-2">
                <div
                  className={`h-[18px] rounded bg-gradient-to-r ${stage.color} shadow-sm flex items-center justify-center mx-auto`}
                  style={{ width: stage.width }}
                >
                  <span className="text-[7px] font-bold text-white/90">{stage.value}</span>
                </div>
              </div>
            ))}
          </div>
          {/* Labels */}
          <div className="flex flex-col gap-[6px] text-[6px] text-slate-500">
            <div className="h-[18px] flex items-center">Visitors</div>
            <div className="h-[18px] flex items-center">Signups</div>
            <div className="h-[18px] flex items-center">Active</div>
            <div className="h-[18px] flex items-center">Paid</div>
          </div>
        </div>
      )
    case 'composed':
      return (
        <svg className="w-full h-full p-2" viewBox="0 0 110 60" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="composedBarGradient" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          {/* Grid */}
          {[15, 30, 45].map((y) => (
            <line key={y} x1="12" y1={y} x2="100" y2={y} stroke="#e2e8f0" strokeWidth="0.5" strokeDasharray="2,2" />
          ))}
          {/* Axis */}
          <line x1="12" y1="52" x2="100" y2="52" stroke="#cbd5e1" strokeWidth="1" />
          <line x1="12" y1="10" x2="12" y2="52" stroke="#cbd5e1" strokeWidth="1" />
          {/* Bars */}
          {[[18, 28], [36, 36], [54, 22], [72, 40], [90, 30]].map(([x, h], i) => (
            <rect key={i} x={x-5} y={52-h} width="10" height={h} fill="url(#composedBarGradient)" rx="1.5" />
          ))}
          {/* Line */}
          <path d="M18,28 L36,20 L54,32 L72,14 L90,24" fill="none" stroke="#ef4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {[[18,28], [36,20], [54,32], [72,14], [90,24]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r="3.5" fill="white" stroke="#ef4444" strokeWidth="1.5" />
          ))}
          {/* Legend */}
          <rect x="15" y="5" width="8" height="4" rx="1" fill="url(#composedBarGradient)" />
          <line x1="26" y1="7" x2="36" y2="7" stroke="#e2e8f0" strokeWidth="2" />
          <line x1="42" y1="7" x2="50" y2="7" stroke="#ef4444" strokeWidth="2" />
          <circle cx="54" cy="7" r="2" fill="#ef4444" />
          <line x1="58" y1="7" x2="68" y2="7" stroke="#e2e8f0" strokeWidth="2" />
        </svg>
      )
    case 'table':
      return (
        <div className="h-full px-3 py-2 flex flex-col">
          {/* Table container with border */}
          <div className="flex-1 bg-white/80 rounded-lg shadow-sm border border-slate-200/80 overflow-hidden flex flex-col">
            {/* Header row */}
            <div className="flex gap-px bg-slate-100 border-b border-slate-200 px-2 py-1.5">
              <div className="flex items-center gap-1 w-[22%]">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <div className="h-2 bg-slate-500 rounded w-full" />
              </div>
              <div className="flex items-center gap-1 w-[28%]">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <div className="h-2 bg-slate-500 rounded w-full" />
              </div>
              <div className="flex items-center gap-1 w-[20%]">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <div className="h-2 bg-slate-500 rounded w-full" />
              </div>
              <div className="flex items-center gap-1 w-[30%]">
                <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                <div className="h-2 bg-slate-500 rounded w-full" />
              </div>
            </div>
            {/* Data rows */}
            {[
              { widths: ['70%', '85%', '60%', '90%'], even: true },
              { widths: ['90%', '65%', '80%', '55%'], even: false },
              { widths: ['60%', '75%', '95%', '70%'], even: true },
              { widths: ['85%', '90%', '50%', '80%'], even: false },
              { widths: ['75%', '55%', '70%', '65%'], even: true },
            ].map((row, i) => (
              <div key={i} className={`flex gap-px px-2 py-1 ${row.even ? 'bg-white' : 'bg-slate-50/80'}`}>
                <div className="w-[22%]"><div className="h-1.5 bg-slate-300 rounded" style={{ width: row.widths[0] }} /></div>
                <div className="w-[28%]"><div className="h-1.5 bg-slate-200 rounded" style={{ width: row.widths[1] }} /></div>
                <div className="w-[20%]"><div className="h-1.5 bg-emerald-200 rounded" style={{ width: row.widths[2] }} /></div>
                <div className="w-[30%]"><div className="h-1.5 bg-slate-200 rounded" style={{ width: row.widths[3] }} /></div>
              </div>
            ))}
          </div>
          {/* Pagination hint */}
          <div className="flex justify-center gap-1 mt-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-slate-400" />
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          </div>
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
  viewMode,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
}: {
  visualization: Visualization
  viewMode: ViewMode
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

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleCardClick}
        className={clsx(
          'group flex items-center gap-5 bg-white rounded-xl border border-slate-200 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-500/5 p-4 transition-all duration-200 cursor-pointer',
          visualization.is_archived && 'opacity-60'
        )}
      >
        {/* Icon */}
        <div className={clsx('p-3 rounded-xl shrink-0', colors.bg, colors.text)}>
          {VISUALIZATION_ICONS[visualization.visualization_type]}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-emerald-600 transition-colors">
              {visualization.name}
            </h3>
            {visualization.is_query_locked && (
              <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
          </div>
          {visualization.description && (
            <p className="text-sm text-slate-500 truncate">{visualization.description}</p>
          )}
          <div className="flex items-center gap-4 mt-1 text-xs text-slate-400">
            <span className={clsx('px-2 py-0.5 rounded-md', colors.bg, colors.text)}>
              {VISUALIZATION_LABELS[visualization.visualization_type]}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {new Date(visualization.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>

        {/* Menu */}
        <div className="relative shrink-0">
          <button
            onClick={(e) => {
              e.preventDefault()
              e.stopPropagation()
              onMenuToggle()
            }}
            className={clsx('p-2 rounded-xl transition-all', isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100')}
          >
            <MoreVertical className="w-5 h-5 text-slate-400" />
          </button>
          {isMenuOpen && (
            <VisualizationMenu
              visualization={visualization}
              onToggle={onMenuToggle}
              onDelete={onDelete}
              onArchive={onArchive}
            />
          )}
        </div>
      </div>
    )
  }

  // Grid View
  return (
    <div
      onClick={handleCardClick}
      className={clsx(
        'group relative bg-white rounded-xl border border-slate-200 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-500/10 transition-all duration-300 cursor-pointer',
        visualization.is_archived && 'opacity-60'
      )}
    >
      {/* Preview Area */}
      <div className={clsx('h-32 relative overflow-hidden rounded-t-xl', colors.bg)}>
        <VisualizationPreview type={visualization.visualization_type} />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_120%,rgba(255,255,255,0.8),transparent_70%)]" />

        {/* Status badges */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {visualization.is_query_locked && (
            <span className="p-1.5 bg-white/90 backdrop-blur-sm rounded-lg shadow-sm" title="Query locked">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
            </span>
          )}
          {visualization.is_archived && (
            <span className="p-1.5 bg-white/90 backdrop-blur-sm rounded-lg shadow-sm" title="Archived">
              <Archive className="w-3.5 h-3.5 text-slate-500" />
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="mb-3">
          <span className={clsx('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium', colors.bg, colors.text)}>
            {VISUALIZATION_ICONS[visualization.visualization_type]}
            {VISUALIZATION_LABELS[visualization.visualization_type]}
          </span>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-emerald-600 transition-colors">
              {visualization.name}
            </h3>
            {visualization.description ? (
              <p className="text-sm text-slate-500 mt-1 line-clamp-2">{visualization.description}</p>
            ) : (
              <p className="text-sm text-slate-400 mt-1 italic">No description</p>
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
              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors opacity-0 group-hover:opacity-100"
            >
              <MoreVertical className="w-4 h-4 text-slate-400" />
            </button>
            {isMenuOpen && (
              <VisualizationMenu
                visualization={visualization}
                onToggle={onMenuToggle}
                onDelete={onDelete}
                onArchive={onArchive}
              />
            )}
          </div>
        </div>

        {/* Meta */}
        <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-100">
          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <Clock className="w-3.5 h-3.5" />
            {new Date(visualization.created_at).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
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

function VisualizationMenu({
  visualization,
  onToggle,
  onDelete,
  onArchive,
}: {
  visualization: Visualization
  onToggle: () => void
  onDelete: () => void
  onArchive: () => void
}) {
  const navigate = useNavigate()

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={(e) => { e.preventDefault(); e.stopPropagation(); onToggle() }} />
      <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-200 py-2 z-50">
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            navigate(`/visualizations/${visualization.id}`)
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Eye className="w-4 h-4 text-slate-400" />
          View
        </button>
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            navigate(`/visualizations/${visualization.id}/edit`)
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Edit3 className="w-4 h-4 text-slate-400" />
          Edit
        </button>
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onArchive()
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          {visualization.is_archived ? (
            <>
              <ArchiveRestore className="w-4 h-4 text-slate-400" />
              Restore
            </>
          ) : (
            <>
              <Archive className="w-4 h-4 text-slate-400" />
              Archive
            </>
          )}
        </button>
        <div className="my-2 border-t border-slate-100" />
        <button
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            onDelete()
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          Delete
        </button>
      </div>
    </>
  )
}
