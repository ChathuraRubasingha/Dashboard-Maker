import { useState, useRef, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  Search,
  LayoutDashboard,
  MoreVertical,
  Trash2,
  Archive,
  Copy,
  Share2,
  Layers,
  Globe,
  Lock,
  X,
  Grid3X3,
  List,
  Edit3,
  Sparkles,
  TrendingUp,
  BarChart3,
  PieChart,
  Activity,
  SlidersHorizontal,
  ChevronDown,
  Clock,
  Calendar,
} from 'lucide-react'
import clsx from 'clsx'
import { dashboardService } from '../services/dashboardService'
import { DeleteConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import type { Dashboard } from '../types'

type ViewMode = 'grid' | 'list'
type SortOption = 'updated' | 'created' | 'name' | 'cards'

export default function DashboardList() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [newDashboardName, setNewDashboardName] = useState('')
  const [newDashboardDesc, setNewDashboardDesc] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortBy, setSortBy] = useState<SortOption>('updated')
  const [showSortDropdown, setShowSortDropdown] = useState(false)
  const sortDropdownRef = useRef<HTMLDivElement>(null)

  // Delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<Dashboard | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Close sort dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (sortDropdownRef.current && !sortDropdownRef.current.contains(e.target as Node)) {
        setShowSortDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const { data: dashboards = [], isLoading } = useQuery({
    queryKey: ['dashboards', showArchived],
    queryFn: () => dashboardService.list(showArchived),
  })

  const createMutation = useMutation({
    mutationFn: dashboardService.create,
    onSuccess: (dashboard) => {
      queryClient.invalidateQueries({ queryKey: ['dashboards'] })
      setIsCreating(false)
      setNewDashboardName('')
      setNewDashboardDesc('')
      toast.success('Dashboard created', 'Your new dashboard is ready')
      navigate(`/dashboards/${dashboard.id}?edit=true`)
    },
    onError: () => {
      toast.error('Failed to create dashboard', 'Please try again')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: dashboardService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboards'] })
      toast.success('Dashboard deleted', 'The dashboard has been permanently removed')
      setDeleteTarget(null)
      setIsDeleting(false)
    },
    onError: () => {
      toast.error('Failed to delete dashboard', 'Please try again')
      setIsDeleting(false)
    },
  })

  const archiveMutation = useMutation({
    mutationFn: (variables: { id: number; archived: boolean }) =>
      dashboardService.update(variables.id, { is_archived: variables.archived }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['dashboards'] })
      toast.success(
        variables.archived ? 'Dashboard archived' : 'Dashboard restored',
        variables.archived ? 'Moved to archived dashboards' : 'Dashboard is now active'
      )
    },
    onError: () => {
      toast.error('Failed to update dashboard', 'Please try again')
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: async (dashboard: Dashboard) => {
      const newDashboard = await dashboardService.create({
        name: `${dashboard.name} (Copy)`,
        description: dashboard.description || undefined,
        layout_config: dashboard.layout_config,
        theme: dashboard.theme,
        background_color: dashboard.background_color,
      })
      return newDashboard
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboards'] })
      toast.success('Dashboard duplicated', 'A copy has been created')
    },
    onError: () => {
      toast.error('Failed to duplicate', 'Please try again')
    },
  })

  const handleDelete = (dashboard: Dashboard) => {
    setDeleteTarget(dashboard)
    setMenuOpenId(null)
  }

  const confirmDelete = () => {
    if (deleteTarget) {
      setIsDeleting(true)
      deleteMutation.mutate(deleteTarget.id)
    }
  }

  const handleCreate = () => {
    if (!newDashboardName.trim()) return
    createMutation.mutate({
      name: newDashboardName.trim(),
      description: newDashboardDesc.trim() || undefined,
    })
  }

  // Filter and sort dashboards
  const filteredDashboards = dashboards.filter((d) => {
    const matchesSearch =
      d.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.description?.toLowerCase().includes(searchQuery.toLowerCase())
    return matchesSearch
  })

  const sortedDashboards = [...filteredDashboards].sort((a, b) => {
    switch (sortBy) {
      case 'name':
        return a.name.localeCompare(b.name)
      case 'created':
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      case 'cards':
        return b.cards.length - a.cards.length
      case 'updated':
      default:
        return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
    }
  })

  const activeDashboards = sortedDashboards.filter((d) => !d.is_archived)
  const archivedDashboards = sortedDashboards.filter((d) => d.is_archived)

  const sortOptions = [
    { value: 'updated', label: 'Last modified', icon: Clock },
    { value: 'created', label: 'Date created', icon: Calendar },
    { value: 'name', label: 'Name', icon: LayoutDashboard },
    { value: 'cards', label: 'Card count', icon: Layers },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50">
      {/* Hero Section - Light mint theme */}
      <div className="relative overflow-hidden bg-gradient-to-br from-white via-teal-50/40 to-emerald-50/30 border-b border-slate-200">
        <div className="absolute inset-0">
          <div className="absolute top-0 left-1/4 w-96 h-96 bg-teal-300/15 rounded-full blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-emerald-300/10 rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-7xl mx-auto px-6 py-12">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-3 mb-3">
                <div className="p-2.5 bg-gradient-to-br from-teal-400 to-emerald-400 rounded-xl shadow-lg shadow-teal-500/20">
                  <LayoutDashboard className="w-6 h-6 text-white" />
                </div>
                <h1 className="text-3xl font-bold text-slate-900">Dashboards</h1>
              </div>
              <p className="text-slate-600 text-lg max-w-xl">
                Create, organize and share interactive dashboards with real-time data visualizations
              </p>
            </div>

            <button
              onClick={() => setIsCreating(true)}
              className="flex items-center gap-2.5 px-6 py-3 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-semibold rounded-xl shadow-lg shadow-teal-500/25 hover:shadow-teal-500/40 transition-all duration-200 hover:scale-[1.02]"
            >
              <Plus className="w-5 h-5" />
              New Dashboard
            </button>
          </div>

          {/* Stats Row */}
          <div className="grid grid-cols-4 gap-4 mt-8">
            {[
              { label: 'Total Dashboards', value: dashboards.length, icon: LayoutDashboard, color: 'teal' },
              { label: 'Active', value: activeDashboards.length, icon: Activity, color: 'emerald' },
              { label: 'Total Cards', value: dashboards.reduce((sum, d) => sum + d.cards.length, 0), icon: Layers, color: 'violet' },
              { label: 'Public', value: dashboards.filter(d => d.is_public).length, icon: Globe, color: 'amber' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="bg-white/80 backdrop-blur-sm border border-slate-200 rounded-xl p-4 hover:bg-white hover:shadow-md transition-all"
              >
                <div className="flex items-center gap-3">
                  <div className={clsx(
                    'p-2 rounded-lg',
                    stat.color === 'teal' && 'bg-teal-100 text-teal-600',
                    stat.color === 'emerald' && 'bg-emerald-100 text-emerald-600',
                    stat.color === 'violet' && 'bg-violet-100 text-violet-600',
                    stat.color === 'amber' && 'bg-amber-100 text-amber-600',
                  )}>
                    <stat.icon className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-slate-900">{stat.value}</p>
                    <p className="text-xs text-slate-500">{stat.label}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Toolbar */}
        <div className="flex items-center justify-between gap-4 mb-6">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search dashboards..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all shadow-sm"
            />
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3">
            {/* Sort Dropdown */}
            <div className="relative" ref={sortDropdownRef}>
              <button
                onClick={() => setShowSortDropdown(!showSortDropdown)}
                className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-sm"
              >
                <SlidersHorizontal className="w-4 h-4 text-slate-400" />
                <span>{sortOptions.find(o => o.value === sortBy)?.label}</span>
                <ChevronDown className={clsx('w-4 h-4 text-slate-400 transition-transform', showSortDropdown && 'rotate-180')} />
              </button>

              {showSortDropdown && (
                <div className="absolute right-0 top-full mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl py-1 z-50">
                  {sortOptions.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => {
                        setSortBy(option.value as SortOption)
                        setShowSortDropdown(false)
                      }}
                      className={clsx(
                        'flex items-center gap-3 w-full px-4 py-2.5 text-sm transition-colors',
                        sortBy === option.value
                          ? 'bg-teal-50 text-teal-700'
                          : 'text-slate-600 hover:bg-slate-50'
                      )}
                    >
                      <option.icon className="w-4 h-4" />
                      {option.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* View Toggle */}
            <div className="flex items-center bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
              <button
                onClick={() => setViewMode('grid')}
                className={clsx(
                  'p-2 rounded-lg transition-all',
                  viewMode === 'grid'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={clsx(
                  'p-2 rounded-lg transition-all',
                  viewMode === 'list'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-600'
                )}
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            {/* Archive Toggle */}
            <button
              onClick={() => setShowArchived(!showArchived)}
              className={clsx(
                'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all shadow-sm',
                showArchived
                  ? 'bg-amber-100 text-amber-700 border border-amber-200'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
              )}
            >
              <Archive className="w-4 h-4" />
              {showArchived ? 'Showing Archived' : 'Show Archived'}
            </button>
          </div>
        </div>

        {/* Dashboard Grid/List */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="bg-white rounded-2xl border border-slate-200 overflow-hidden animate-pulse">
                <div className="h-40 bg-slate-100" />
                <div className="p-5">
                  <div className="h-5 bg-slate-100 rounded-lg w-3/4 mb-3" />
                  <div className="h-4 bg-slate-100 rounded-lg w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredDashboards.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="w-24 h-24 bg-gradient-to-br from-slate-100 to-slate-200 rounded-3xl flex items-center justify-center mb-6">
              <LayoutDashboard className="w-12 h-12 text-slate-400" />
            </div>
            <h3 className="text-xl font-semibold text-slate-900 mb-2">
              {searchQuery ? 'No dashboards found' : 'No dashboards yet'}
            </h3>
            <p className="text-slate-500 mb-6 text-center max-w-md">
              {searchQuery
                ? `No dashboards match "${searchQuery}". Try a different search term.`
                : 'Create your first dashboard to start visualizing your data.'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setIsCreating(true)}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-teal-500 to-emerald-500 text-white font-semibold rounded-xl shadow-lg shadow-teal-500/25 hover:shadow-teal-500/40 transition-all"
              >
                <Plus className="w-5 h-5" />
                Create Your First Dashboard
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Active Dashboards */}
            {activeDashboards.length > 0 && (
              <div>
                <div className={clsx(
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                    : 'space-y-3'
                )}>
                  {activeDashboards.map((dashboard) => (
                    <DashboardCard
                      key={dashboard.id}
                      dashboard={dashboard}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === dashboard.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === dashboard.id ? null : dashboard.id)}
                      onDelete={() => handleDelete(dashboard)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: dashboard.id, archived: !dashboard.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateMutation.mutate(dashboard)
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Archived Dashboards */}
            {showArchived && archivedDashboards.length > 0 && (
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <Archive className="w-5 h-5 text-slate-400" />
                  <h2 className="text-lg font-semibold text-slate-700">Archived</h2>
                  <span className="px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
                    {archivedDashboards.length}
                  </span>
                </div>
                <div className={clsx(
                  viewMode === 'grid'
                    ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
                    : 'space-y-3'
                )}>
                  {archivedDashboards.map((dashboard) => (
                    <DashboardCard
                      key={dashboard.id}
                      dashboard={dashboard}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === dashboard.id}
                      onMenuToggle={() => setMenuOpenId(menuOpenId === dashboard.id ? null : dashboard.id)}
                      onDelete={() => handleDelete(dashboard)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: dashboard.id, archived: !dashboard.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateMutation.mutate(dashboard)
                        setMenuOpenId(null)
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create Dashboard Modal */}
      {isCreating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={() => setIsCreating(false)}
          />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden mx-4">
            {/* Modal Header */}
            <div className="relative bg-gradient-to-br from-teal-50 via-white to-emerald-50/50 border-b border-slate-200 px-6 py-5">
              <button
                onClick={() => setIsCreating(false)}
                className="absolute right-4 top-4 p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-gradient-to-br from-teal-400 to-emerald-400 rounded-xl shadow-lg shadow-teal-500/20">
                  <Sparkles className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">Create New Dashboard</h2>
                  <p className="text-slate-500 text-sm">Set up your dashboard details</p>
                </div>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Dashboard Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., Sales Overview, Marketing KPIs"
                  value={newDashboardName}
                  onChange={(e) => setNewDashboardName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Description <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <textarea
                  placeholder="Describe what this dashboard will show..."
                  value={newDashboardDesc}
                  onChange={(e) => setNewDashboardDesc(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 transition-all resize-none"
                />
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setIsCreating(false)}
                className="px-5 py-2.5 text-slate-600 font-medium rounded-xl hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleCreate}
                disabled={!newDashboardName.trim() || createMutation.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 text-white font-semibold rounded-xl shadow-lg shadow-teal-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {createMutation.isPending ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Creating...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    Create Dashboard
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <DeleteConfirmDialog
        isOpen={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
        itemName={deleteTarget?.name}
        itemType="dashboard"
        isLoading={isDeleting}
      />
    </div>
  )
}

// Dashboard Card Component
function DashboardCard({
  dashboard,
  viewMode,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  dashboard: Dashboard
  viewMode: ViewMode
  isMenuOpen: boolean
  onMenuToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()
  const cardCount = dashboard.cards.length

  // Get chart icons for preview
  const chartIcons = [BarChart3, PieChart, TrendingUp, Activity]

  if (viewMode === 'list') {
    return (
      <div
        className={clsx(
          'group flex items-center gap-5 bg-white rounded-xl border border-slate-200 hover:border-teal-300 hover:shadow-lg hover:shadow-teal-500/5 p-4 transition-all duration-200',
          dashboard.is_archived && 'opacity-60'
        )}
      >
        {/* Preview Icon */}
        <Link
          to={`/dashboards/${dashboard.id}`}
          className="w-16 h-16 bg-gradient-to-br from-teal-400 to-emerald-400 rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-teal-500/20 hover:scale-105 transition-transform"
        >
          <LayoutDashboard className="w-8 h-8 text-white" />
        </Link>

        {/* Content */}
        <Link to={`/dashboards/${dashboard.id}`} className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-teal-600 transition-colors">
              {dashboard.name}
            </h3>
            {dashboard.is_public ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-medium rounded-full">
                <Globe className="w-3 h-3" />
                Public
              </span>
            ) : (
              <Lock className="w-4 h-4 text-slate-400" />
            )}
          </div>
          {dashboard.description && (
            <p className="text-sm text-slate-500 truncate mb-2">{dashboard.description}</p>
          )}
          <div className="flex items-center gap-4 text-xs text-slate-400">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              {cardCount} card{cardCount !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {new Date(dashboard.updated_at || dashboard.created_at).toLocaleDateString()}
            </span>
          </div>
        </Link>

        {/* Quick Actions */}
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <button
            onClick={() => navigate(`/dashboards/${dashboard.id}?edit=true`)}
            className="p-2.5 rounded-xl hover:bg-teal-50 text-slate-400 hover:text-teal-600 transition-all"
            title="Edit"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={onDuplicate}
            className="p-2.5 rounded-xl hover:bg-violet-50 text-slate-400 hover:text-violet-600 transition-all"
            title="Duplicate"
          >
            <Copy className="w-4 h-4" />
          </button>
        </div>

        {/* Menu */}
        <div className="relative shrink-0">
          <button
            onClick={onMenuToggle}
            className={clsx(
              'p-2 rounded-xl transition-all',
              isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'
            )}
          >
            <MoreVertical className="w-5 h-5 text-slate-400" />
          </button>
          {isMenuOpen && (
            <DropdownMenu
              dashboard={dashboard}
              onToggle={onMenuToggle}
              onDelete={onDelete}
              onArchive={onArchive}
              onDuplicate={onDuplicate}
            />
          )}
        </div>
      </div>
    )
  }

  // Grid View
  return (
    <div
      className={clsx(
        'group relative bg-white rounded-2xl border border-slate-200 hover:border-teal-300 hover:shadow-xl hover:shadow-teal-500/10 transition-all duration-300 overflow-hidden',
        dashboard.is_archived && 'opacity-60'
      )}
    >
      {/* Preview Area */}
      <Link
        to={`/dashboards/${dashboard.id}`}
        className="block h-44 bg-gradient-to-br from-slate-50 to-slate-100 relative overflow-hidden"
      >
        {/* Decorative Grid Pattern */}
        <div className="absolute inset-4 grid grid-cols-3 gap-2">
          {cardCount > 0 ? (
            [...Array(Math.min(cardCount, 6))].map((_, i) => {
              const Icon = chartIcons[i % chartIcons.length]
              return (
                <div
                  key={i}
                  className={clsx(
                    'rounded-xl flex items-center justify-center transition-all duration-300',
                    i === 0 && 'col-span-2 row-span-2 bg-gradient-to-br from-teal-500/20 to-emerald-500/20',
                    i === 1 && 'bg-violet-500/15',
                    i === 2 && 'bg-amber-500/15',
                    i > 2 && 'bg-slate-200/50'
                  )}
                >
                  <Icon className={clsx(
                    'transition-all',
                    i === 0 ? 'w-10 h-10 text-teal-600/60' : 'w-5 h-5 text-slate-400/60'
                  )} />
                </div>
              )
            })
          ) : (
            <div className="col-span-3 row-span-3 flex items-center justify-center">
              <div className="text-center">
                <LayoutDashboard className="w-12 h-12 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-400">Empty dashboard</p>
              </div>
            </div>
          )}
        </div>

        {/* Status Badge */}
        <div className="absolute top-3 right-3">
          {dashboard.is_public ? (
            <span className="flex items-center gap-1 px-2.5 py-1 bg-emerald-500 text-white text-xs font-medium rounded-full shadow-lg">
              <Globe className="w-3 h-3" />
              Public
            </span>
          ) : (
            <span className="flex items-center gap-1 px-2.5 py-1 bg-slate-700/80 backdrop-blur-sm text-white text-xs font-medium rounded-full">
              <Lock className="w-3 h-3" />
              Private
            </span>
          )}
        </div>

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-900/80 via-slate-900/40 to-transparent opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-end justify-center pb-6 gap-3">
          <span className="px-5 py-2.5 bg-white rounded-xl shadow-xl text-sm font-semibold text-slate-900 hover:bg-slate-50 transition-colors">
            View
          </span>
          <button
            onClick={(e) => {
              e.preventDefault()
              navigate(`/dashboards/${dashboard.id}?edit=true`)
            }}
            className="px-5 py-2.5 bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 rounded-xl shadow-xl text-sm font-semibold text-white transition-all"
          >
            Edit
          </button>
        </div>
      </Link>

      {/* Card Content */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <Link to={`/dashboards/${dashboard.id}`} className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-teal-600 transition-colors text-lg">
              {dashboard.name}
            </h3>
            {dashboard.description && (
              <p className="text-sm text-slate-500 line-clamp-2 mt-1">{dashboard.description}</p>
            )}
          </Link>
          <div className="relative shrink-0">
            <button
              onClick={onMenuToggle}
              className={clsx(
                'p-2 rounded-xl transition-all',
                isMenuOpen ? 'bg-slate-100' : 'hover:bg-slate-100'
              )}
            >
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>
            {isMenuOpen && (
              <DropdownMenu
                dashboard={dashboard}
                onToggle={onMenuToggle}
                onDelete={onDelete}
                onArchive={onArchive}
                onDuplicate={onDuplicate}
              />
            )}
          </div>
        </div>

        {/* Meta Info */}
        <div className="flex items-center gap-4 mt-4 pt-4 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <Layers className="w-3.5 h-3.5 text-slate-400" />
            {cardCount} card{cardCount !== 1 ? 's' : ''}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            {new Date(dashboard.updated_at || dashboard.created_at).toLocaleDateString()}
          </span>
        </div>
      </div>
    </div>
  )
}

// Dropdown Menu Component
function DropdownMenu({
  dashboard,
  onToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  dashboard: Dashboard
  onToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onToggle} />
      <div className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-2xl border border-slate-200 py-2 z-50 overflow-hidden">
        <button
          onClick={() => {
            navigate(`/dashboards/${dashboard.id}?edit=true`)
            onToggle()
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Edit3 className="w-4 h-4 text-slate-400" />
          Edit Dashboard
        </button>
        <button
          onClick={onDuplicate}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Copy className="w-4 h-4 text-slate-400" />
          Duplicate
        </button>
        <button
          onClick={() => {
            navigator.clipboard.writeText(window.location.origin + `/dashboards/${dashboard.id}`)
            onToggle()
          }}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Share2 className="w-4 h-4 text-slate-400" />
          Copy Link
        </button>
        <div className="my-2 border-t border-slate-100" />
        <button
          onClick={onArchive}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <Archive className="w-4 h-4 text-slate-400" />
          {dashboard.is_archived ? 'Restore' : 'Archive'}
        </button>
        <button
          onClick={onDelete}
          className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors"
        >
          <Trash2 className="w-4 h-4" />
          Delete
        </button>
      </div>
    </>
  )
}
