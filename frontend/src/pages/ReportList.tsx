/**
 * ReportList Page
 *
 * List page for Widget Reports and Excel Reports with tabbed interface.
 * Uses ListPageLayout for consistent styling with other list pages.
 */

import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Plus,
  MoreVertical,
  Trash2,
  Archive,
  FileText,
  FileSpreadsheet,
  Eye,
  Copy,
  Link2,
  Calendar,
  Layers,
  Globe,
  Lock,
  ChevronDown,
  Clock,
  Type,
} from 'lucide-react'
import clsx from 'clsx'
import { reportService } from '../services/reportService'
import { excelReportService } from '../services/excelReportService'
import { DeleteConfirmDialog } from '../components/ui/ConfirmDialog'
import { useToast } from '../components/ui/Toast'
import {
  ListPageLayout,
  ListPageToolbar,
  ListPageSkeleton,
  type ViewMode,
  type SortOption,
  type SortOptionConfig,
  type StatItem,
} from '../components/composite/ListPageLayout'
import type { ReportListItem, ExcelTemplateReportListItem } from '../types'

type ReportTab = 'widget' | 'excel'

// Custom sort options for reports (no 'items' option)
const sortOptions: SortOptionConfig[] = [
  { value: 'updated', label: 'Last modified', icon: Clock },
  { value: 'created', label: 'Date created', icon: Calendar },
  { value: 'name', label: 'Name', icon: Type },
]

export default function ReportList() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const toast = useToast()

  const [activeTab, setActiveTab] = useState<ReportTab>('widget')
  const [searchQuery, setSearchQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [menuOpenId, setMenuOpenId] = useState<number | null>(null)
  const [menuOpenType, setMenuOpenType] = useState<'widget' | 'excel' | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortBy, setSortBy] = useState<SortOption>('updated')
  const [showNewMenu, setShowNewMenu] = useState(false)

  // Delete confirmation state
  const [deleteWidgetTarget, setDeleteWidgetTarget] = useState<ReportListItem | null>(null)
  const [deleteExcelTarget, setDeleteExcelTarget] = useState<ExcelTemplateReportListItem | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Fetch widget-based reports
  const { data: reports = [], isLoading } = useQuery({
    queryKey: ['reports', showArchived],
    queryFn: () => reportService.list(showArchived),
  })

  // Fetch Excel template reports
  const { data: excelReports = [], isLoading: isLoadingExcel } = useQuery({
    queryKey: ['excel-reports', showArchived],
    queryFn: () => excelReportService.list(showArchived),
  })

  const deleteMutation = useMutation({
    mutationFn: reportService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      toast.success('Report deleted', 'The report has been permanently removed')
      setDeleteWidgetTarget(null)
      setIsDeleting(false)
    },
    onError: () => {
      toast.error('Failed to delete report', 'Please try again')
      setIsDeleting(false)
    },
  })

  const archiveMutation = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      reportService.update(id, { is_archived: archived }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      toast.success(
        variables.archived ? 'Report archived' : 'Report restored',
        variables.archived ? 'The report has been archived' : 'The report has been restored'
      )
    },
    onError: () => {
      toast.error('Operation failed', 'Please try again')
    },
  })

  const duplicateMutation = useMutation({
    mutationFn: (id: number) => reportService.duplicate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['reports'] })
      toast.success('Report duplicated', 'A copy of the report has been created')
    },
    onError: () => {
      toast.error('Failed to duplicate report', 'Please try again')
    },
  })

  // Excel report mutations
  const deleteExcelMutation = useMutation({
    mutationFn: excelReportService.delete,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['excel-reports'] })
      toast.success('Excel report deleted', 'The report has been permanently removed')
      setDeleteExcelTarget(null)
      setIsDeleting(false)
    },
    onError: () => {
      toast.error('Failed to delete Excel report', 'Please try again')
      setIsDeleting(false)
    },
  })

  const archiveExcelMutation = useMutation({
    mutationFn: ({ id, archived }: { id: number; archived: boolean }) =>
      excelReportService.update(id, { is_archived: archived }),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['excel-reports'] })
      toast.success(
        variables.archived ? 'Excel report archived' : 'Excel report restored',
        variables.archived ? 'The report has been archived' : 'The report has been restored'
      )
    },
    onError: () => {
      toast.error('Operation failed', 'Please try again')
    },
  })

  const duplicateExcelMutation = useMutation({
    mutationFn: (id: number) => excelReportService.duplicate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['excel-reports'] })
      toast.success('Excel report duplicated', 'A copy of the report has been created')
    },
    onError: () => {
      toast.error('Failed to duplicate Excel report', 'Please try again')
    },
  })

  // Delete confirmation handlers
  const handleDeleteWidget = (report: ReportListItem) => {
    setDeleteWidgetTarget(report)
    setMenuOpenId(null)
  }

  const confirmDeleteWidget = () => {
    if (deleteWidgetTarget) {
      setIsDeleting(true)
      deleteMutation.mutate(deleteWidgetTarget.id)
    }
  }

  const handleDeleteExcel = (report: ExcelTemplateReportListItem) => {
    setDeleteExcelTarget(report)
    setMenuOpenId(null)
  }

  const confirmDeleteExcel = () => {
    if (deleteExcelTarget) {
      setIsDeleting(true)
      deleteExcelMutation.mutate(deleteExcelTarget.id)
    }
  }

  // Filter and sort reports
  const filteredReports = reports
    .filter((r) => r.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name)
        case 'created':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        case 'updated':
        default:
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
      }
    })

  const activeReports = filteredReports.filter(r => !r.is_archived)
  const archivedReports = filteredReports.filter(r => r.is_archived)

  // Filter and sort Excel reports
  const filteredExcelReports = excelReports
    .filter((r) => r.name.toLowerCase().includes(searchQuery.toLowerCase()))
    .sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name)
        case 'created':
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        case 'updated':
        default:
          return new Date(b.updated_at || b.created_at).getTime() - new Date(a.updated_at || a.created_at).getTime()
      }
    })

  const activeExcelReports = filteredExcelReports.filter(r => !r.is_archived)
  const archivedExcelReports = filteredExcelReports.filter(r => r.is_archived)

  const totalReports = reports.length + excelReports.length
  const totalShared = reports.filter(r => r.is_public).length + excelReports.filter(r => r.is_public).length

  // Stats for ListPageLayout
  const stats: StatItem[] = [
    { label: 'Total Reports', value: totalReports, icon: <FileText className="w-5 h-5" />, color: 'violet' },
    { label: 'Widget Reports', value: reports.length, icon: <FileText className="w-5 h-5" />, color: 'violet' },
    { label: 'Excel Reports', value: excelReports.length, icon: <FileSpreadsheet className="w-5 h-5" />, color: 'emerald' },
    { label: 'Shared', value: totalShared, icon: <Globe className="w-5 h-5" />, color: 'blue' },
  ]

  // Tab buttons component for toolbar
  const TabButtons = (
    <div className="flex items-center gap-2">
      <button
        onClick={() => setActiveTab('widget')}
        className={clsx(
          'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all',
          activeTab === 'widget'
            ? 'bg-violet-100 text-violet-700'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
        )}
      >
        <FileText className="w-4 h-4" />
        Widget
        <span className={clsx(
          'px-1.5 py-0.5 text-xs rounded-full',
          activeTab === 'widget' ? 'bg-violet-200 text-violet-700' : 'bg-slate-100 text-slate-500'
        )}>
          {reports.length}
        </span>
      </button>
      <button
        onClick={() => setActiveTab('excel')}
        className={clsx(
          'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all',
          activeTab === 'excel'
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
        )}
      >
        <FileSpreadsheet className="w-4 h-4" />
        Excel
        <span className={clsx(
          'px-1.5 py-0.5 text-xs rounded-full',
          activeTab === 'excel' ? 'bg-emerald-200 text-emerald-700' : 'bg-slate-100 text-slate-500'
        )}>
          {excelReports.length}
        </span>
      </button>
    </div>
  )

  // Archive toggle component
  const ArchiveToggle = (
    <label className="flex items-center gap-2 px-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm text-slate-600 cursor-pointer hover:bg-slate-50 transition-colors">
      <input
        type="checkbox"
        checked={showArchived}
        onChange={(e) => setShowArchived(e.target.checked)}
        className="w-4 h-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500"
      />
      <Archive className="w-4 h-4 text-slate-400" />
      <span className="hidden sm:inline">Archived</span>
    </label>
  )

  // Hero dropdown button for creating new reports
  const HeroNewReportButton = (
    <div className="relative">
      <button
        onClick={() => setShowNewMenu(!showNewMenu)}
        className="flex items-center gap-2.5 px-6 py-3 bg-white hover:bg-violet-50 font-semibold rounded-xl shadow-lg shadow-violet-900/25 text-violet-600 transition-all duration-200 hover:scale-[1.02]"
      >
        <Plus className="w-5 h-5" />
        New Report
        <ChevronDown className={clsx('w-4 h-4 transition-transform', showNewMenu && 'rotate-180')} />
      </button>
      {showNewMenu && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setShowNewMenu(false)} />
          <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-2xl border border-slate-200 py-2 z-20">
            <button
              onClick={() => {
                navigate('/reports/new')
                setShowNewMenu(false)
              }}
              className="flex items-start gap-4 w-full px-4 py-3 text-left hover:bg-violet-50 transition-colors"
            >
              <div className="p-2.5 bg-violet-100 rounded-xl">
                <FileText className="w-6 h-6 text-violet-600" />
              </div>
              <div>
                <div className="font-semibold text-slate-900">Widget Report</div>
                <div className="text-sm text-slate-500">Visual report with charts, tables & text</div>
              </div>
            </button>
            <button
              onClick={() => {
                navigate('/excel-templates')
                setShowNewMenu(false)
              }}
              className="flex items-start gap-4 w-full px-4 py-3 text-left hover:bg-emerald-50 transition-colors"
            >
              <div className="p-2.5 bg-emerald-100 rounded-xl">
                <FileSpreadsheet className="w-6 h-6 text-emerald-600" />
              </div>
              <div>
                <div className="font-semibold text-slate-900">Excel Report</div>
                <div className="text-sm text-slate-500">Upload template & map data sources</div>
              </div>
            </button>
          </div>
        </>
      )}
    </div>
  )

  // Render content based on active tab
  const renderContent = () => {
    const isCurrentLoading = activeTab === 'widget' ? isLoading : isLoadingExcel
    const currentActiveItems = activeTab === 'widget' ? activeReports : activeExcelReports
    const currentArchivedItems = activeTab === 'widget' ? archivedReports : archivedExcelReports
    const currentFilteredItems = activeTab === 'widget' ? filteredReports : filteredExcelReports

    if (isCurrentLoading) {
      return <ListPageSkeleton viewMode={viewMode} count={6} />
    }

    if (currentFilteredItems.length === 0) {
      return (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200">
          <div className={clsx(
            'w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-6',
            activeTab === 'widget' ? 'bg-violet-100' : 'bg-emerald-100'
          )}>
            {activeTab === 'widget' ? (
              <FileText className="w-10 h-10 text-violet-600" />
            ) : (
              <FileSpreadsheet className="w-10 h-10 text-emerald-600" />
            )}
          </div>
          <h3 className="text-xl font-semibold text-slate-900 mb-2">
            {searchQuery
              ? `No ${activeTab === 'widget' ? 'widget' : 'Excel'} reports found`
              : `No ${activeTab === 'widget' ? 'widget' : 'Excel'} reports yet`}
          </h3>
          <p className="text-slate-500 mb-6 max-w-md mx-auto">
            {searchQuery
              ? `No reports match "${searchQuery}". Try a different search term.`
              : activeTab === 'widget'
                ? 'Create your first widget report to combine visualizations into shareable documents.'
                : 'Create your first Excel report by uploading a template with placeholders.'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => navigate(activeTab === 'widget' ? '/reports/new' : '/excel-templates')}
              className={clsx(
                'inline-flex items-center gap-2 px-6 py-3 text-white font-semibold rounded-xl transition-colors',
                activeTab === 'widget'
                  ? 'bg-violet-600 hover:bg-violet-700'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              )}
            >
              <Plus className="w-5 h-5" />
              Create {activeTab === 'widget' ? 'Widget' : 'Excel'} Report
            </button>
          )}
        </div>
      )
    }

    return (
      <div className="space-y-8">
        {/* Search results count */}
        {searchQuery && (
          <div className="text-sm text-slate-500">
            Found {currentFilteredItems.length} report{currentFilteredItems.length !== 1 ? 's' : ''} matching "{searchQuery}"
          </div>
        )}

        {/* Active Items */}
        {currentActiveItems.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-slate-900 mb-4">
              Active Reports ({currentActiveItems.length})
            </h2>
            <div className={clsx(
              viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
                : 'space-y-3'
            )}>
              {activeTab === 'widget'
                ? (currentActiveItems as ReportListItem[]).map((report) => (
                    <ReportCard
                      key={report.id}
                      report={report}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === report.id && menuOpenType === 'widget'}
                      onMenuToggle={() => {
                        setMenuOpenId(menuOpenId === report.id ? null : report.id)
                        setMenuOpenType('widget')
                      }}
                      onDelete={() => handleDeleteWidget(report)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: report.id, archived: !report.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateMutation.mutate(report.id)
                        setMenuOpenId(null)
                      }}
                    />
                  ))
                : (currentActiveItems as ExcelTemplateReportListItem[]).map((report) => (
                    <ExcelReportCard
                      key={report.id}
                      report={report}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === report.id && menuOpenType === 'excel'}
                      onMenuToggle={() => {
                        setMenuOpenId(menuOpenId === report.id ? null : report.id)
                        setMenuOpenType('excel')
                      }}
                      onDelete={() => handleDeleteExcel(report)}
                      onArchive={() => {
                        archiveExcelMutation.mutate({ id: report.id, archived: !report.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateExcelMutation.mutate(report.id)
                        setMenuOpenId(null)
                      }}
                    />
                  ))
              }
            </div>
          </div>
        )}

        {/* Archived Items */}
        {showArchived && currentArchivedItems.length > 0 && (
          <div>
            <h2 className="text-lg font-semibold text-slate-500 mb-4">
              Archived ({currentArchivedItems.length})
            </h2>
            <div className={clsx(
              viewMode === 'grid'
                ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5'
                : 'space-y-3'
            )}>
              {activeTab === 'widget'
                ? (currentArchivedItems as ReportListItem[]).map((report) => (
                    <ReportCard
                      key={report.id}
                      report={report}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === report.id && menuOpenType === 'widget'}
                      onMenuToggle={() => {
                        setMenuOpenId(menuOpenId === report.id ? null : report.id)
                        setMenuOpenType('widget')
                      }}
                      onDelete={() => handleDeleteWidget(report)}
                      onArchive={() => {
                        archiveMutation.mutate({ id: report.id, archived: !report.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateMutation.mutate(report.id)
                        setMenuOpenId(null)
                      }}
                    />
                  ))
                : (currentArchivedItems as ExcelTemplateReportListItem[]).map((report) => (
                    <ExcelReportCard
                      key={report.id}
                      report={report}
                      viewMode={viewMode}
                      isMenuOpen={menuOpenId === report.id && menuOpenType === 'excel'}
                      onMenuToggle={() => {
                        setMenuOpenId(menuOpenId === report.id ? null : report.id)
                        setMenuOpenType('excel')
                      }}
                      onDelete={() => handleDeleteExcel(report)}
                      onArchive={() => {
                        archiveExcelMutation.mutate({ id: report.id, archived: !report.is_archived })
                        setMenuOpenId(null)
                      }}
                      onDuplicate={() => {
                        duplicateExcelMutation.mutate(report.id)
                        setMenuOpenId(null)
                      }}
                    />
                  ))
              }
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <ListPageLayout
        theme="reports"
        title="Reports"
        description="Build professional reports combining visualizations, tables, and insights for sharing"
        icon={<FileText className="w-6 h-6" />}
        primaryActionContent={HeroNewReportButton}
        stats={stats}
        toolbar={
          <div className="space-y-4">
            {/* Tab buttons */}
            <div className="flex items-center gap-4">
              {TabButtons}
            </div>
            {/* Toolbar */}
            <ListPageToolbar
              searchValue={searchQuery}
              onSearchChange={setSearchQuery}
              searchPlaceholder={`Search ${activeTab === 'widget' ? 'widget' : 'Excel'} reports...`}
              sortValue={sortBy}
              onSortChange={setSortBy}
              sortOptions={sortOptions}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
              focusColor="violet"
              extraControls={ArchiveToggle}
            />
          </div>
        }
      >
        {renderContent()}
      </ListPageLayout>

      {/* Delete Confirmation Dialogs */}
      <DeleteConfirmDialog
        isOpen={deleteWidgetTarget !== null}
        onClose={() => setDeleteWidgetTarget(null)}
        onConfirm={confirmDeleteWidget}
        itemName={deleteWidgetTarget?.name}
        itemType="report"
        isLoading={isDeleting}
      />

      <DeleteConfirmDialog
        isOpen={deleteExcelTarget !== null}
        onClose={() => setDeleteExcelTarget(null)}
        onConfirm={confirmDeleteExcel}
        itemName={deleteExcelTarget?.name}
        itemType="Excel report"
        isLoading={isDeleting}
      />
    </>
  )
}

// Widget Report Card Component
function ReportCard({
  report,
  viewMode,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  report: ReportListItem
  viewMode: ViewMode
  isMenuOpen: boolean
  onMenuToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()

  const handleClick = () => {
    navigate(`/reports/${report.id}`)
  }

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleClick}
        className={clsx(
          'flex items-center gap-4 bg-white rounded-xl border border-slate-200 hover:border-violet-300 hover:shadow-md p-4 transition-all group cursor-pointer',
          report.is_archived && 'opacity-60'
        )}
      >
        {/* Preview Icon */}
        <div className="w-14 h-14 bg-gradient-to-br from-violet-500 to-purple-600 rounded-xl flex items-center justify-center shrink-0">
          <FileText className="w-7 h-7 text-white" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-violet-600 transition-colors">
              {report.name}
            </h3>
            {report.is_public ? (
              <Globe className="w-4 h-4 text-green-500 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </div>
          {report.description && (
            <p className="text-sm text-slate-500 truncate mt-0.5">{report.description}</p>
          )}
          <div className="flex items-center gap-4 mt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              {report.block_count} block{report.block_count !== 1 ? 's' : ''}
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(report.updated_at || report.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="relative shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onMenuToggle()
            }}
            className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <MoreVertical className="w-5 h-5 text-slate-400" />
          </button>
          {isMenuOpen && (
            <DropdownMenu
              report={report}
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

  return (
    <div
      onClick={handleClick}
      className={clsx(
        'group relative bg-white rounded-2xl border border-slate-200 hover:border-violet-300 hover:shadow-lg transition-all cursor-pointer',
        report.is_archived && 'opacity-60'
      )}
    >
      {/* Preview Area */}
      <div className="h-36 bg-gradient-to-br from-slate-50 to-slate-100 relative overflow-hidden rounded-t-2xl">
        {/* Document Preview Pattern */}
        <div className="absolute inset-4 flex flex-col gap-2">
          {/* Header block */}
          <div className="h-4 w-3/4 bg-slate-300 rounded opacity-50" />
          <div className="h-2 w-1/2 bg-slate-200 rounded opacity-50" />

          {/* Content blocks */}
          <div className="flex-1 grid grid-cols-2 gap-2 mt-2">
            <div className="bg-violet-200 rounded opacity-60" />
            <div className="space-y-2">
              <div className="h-2 bg-slate-200 rounded opacity-50" />
              <div className="h-2 bg-slate-200 rounded opacity-50" />
              <div className="h-2 w-3/4 bg-slate-200 rounded opacity-50" />
            </div>
          </div>

          {/* Table preview */}
          <div className="h-8 bg-indigo-100 rounded opacity-60 flex items-center gap-1 px-2">
            <div className="h-1.5 flex-1 bg-indigo-300 rounded" />
            <div className="h-1.5 flex-1 bg-indigo-300 rounded" />
            <div className="h-1.5 flex-1 bg-indigo-300 rounded" />
          </div>
        </div>

        {/* Block Count Badge */}
        <div className="absolute top-3 left-3">
          <span className="inline-flex items-center gap-1 px-2 py-1 bg-white/90 backdrop-blur-sm text-slate-700 text-xs font-medium rounded-full shadow-sm">
            <Layers className="w-3 h-3" />
            {report.block_count} blocks
          </span>
        </div>

        {/* Status Badge */}
        <div className="absolute top-3 right-3">
          {report.is_public ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
              <Globe className="w-3 h-3" />
              Shared
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
              <Lock className="w-3 h-3" />
              Private
            </span>
          )}
        </div>

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-violet-600/0 group-hover:bg-violet-600/10 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
          <span className="px-4 py-2 bg-white rounded-lg shadow-lg text-sm font-medium text-violet-600">
            Open Report
          </span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-violet-600 transition-colors">
              {report.name}
            </h3>
            {report.description && (
              <p className="text-sm text-slate-500 line-clamp-2 mt-1">{report.description}</p>
            )}
          </div>
          <div className="relative shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation()
                onMenuToggle()
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>
            {isMenuOpen && (
              <DropdownMenu
                report={report}
                onToggle={onMenuToggle}
                onDelete={onDelete}
                onArchive={onArchive}
                onDuplicate={onDuplicate}
              />
            )}
          </div>
        </div>

        {/* Meta Info */}
        <div className="flex items-center gap-3 mt-4 pt-3 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {report.updated_at
              ? `Updated ${new Date(report.updated_at).toLocaleDateString()}`
              : `Created ${new Date(report.created_at).toLocaleDateString()}`}
          </span>
        </div>
      </div>
    </div>
  )
}

function DropdownMenu({
  report,
  onToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  report: ReportListItem
  onToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); onToggle() }} />
      <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
        <button
          onClick={(e) => {
            e.stopPropagation()
            navigate(`/reports/${report.id}`)
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Eye className="w-4 h-4 text-slate-400" />
          View / Edit
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDuplicate()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Copy className="w-4 h-4 text-slate-400" />
          Duplicate
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            navigator.clipboard.writeText(window.location.origin + `/reports/${report.id}`)
            onToggle()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Link2 className="w-4 h-4 text-slate-400" />
          Copy Link
        </button>
        <div className="my-1.5 border-t border-slate-100" />
        <button
          onClick={(e) => {
            e.stopPropagation()
            onArchive()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Archive className="w-4 h-4 text-slate-400" />
          {report.is_archived ? 'Restore' : 'Archive'}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
        >
          <Trash2 className="w-4 h-4" />
          Delete
        </button>
      </div>
    </>
  )
}

// Excel Report Card Component
function ExcelReportCard({
  report,
  viewMode,
  isMenuOpen,
  onMenuToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  report: ExcelTemplateReportListItem
  viewMode: ViewMode
  isMenuOpen: boolean
  onMenuToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()

  const handleClick = () => {
    navigate(`/excel-reports/${report.id}`)
  }

  if (viewMode === 'list') {
    return (
      <div
        onClick={handleClick}
        className={clsx(
          'flex items-center gap-4 bg-white rounded-xl border border-slate-200 hover:border-emerald-300 hover:shadow-md p-4 transition-all group cursor-pointer',
          report.is_archived && 'opacity-60'
        )}
      >
        {/* Preview Icon */}
        <div className="w-14 h-14 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shrink-0">
          <FileSpreadsheet className="w-7 h-7 text-white" />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-emerald-600 transition-colors">
              {report.name}
            </h3>
            {report.is_public ? (
              <Globe className="w-4 h-4 text-green-500 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 text-slate-400 shrink-0" />
            )}
          </div>
          {report.description && (
            <p className="text-sm text-slate-500 truncate mt-0.5">{report.description}</p>
          )}
          <div className="flex items-center gap-4 mt-2 text-xs text-slate-400">
            <span className="flex items-center gap-1">
              <Layers className="w-3.5 h-3.5" />
              {report.mapped_count}/{report.placeholder_count} mapped
            </span>
            <span className="flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              {new Date(report.updated_at || report.created_at).toLocaleDateString()}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="relative shrink-0">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onMenuToggle()
            }}
            className="p-2 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <MoreVertical className="w-5 h-5 text-slate-400" />
          </button>
          {isMenuOpen && (
            <ExcelDropdownMenu
              report={report}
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

  return (
    <div
      onClick={handleClick}
      className={clsx(
        'group relative bg-white rounded-2xl border border-slate-200 hover:border-emerald-300 hover:shadow-lg transition-all cursor-pointer',
        report.is_archived && 'opacity-60'
      )}
    >
      {/* Preview Area */}
      <div className="h-36 bg-gradient-to-br from-emerald-50 to-teal-50 relative overflow-hidden rounded-t-2xl">
        {/* Excel Preview Pattern */}
        <div className="absolute inset-4 flex flex-col gap-2">
          {/* Spreadsheet Header */}
          <div className="flex gap-1">
            <div className="h-4 w-8 bg-emerald-200 rounded opacity-60" />
            <div className="h-4 w-8 bg-emerald-200 rounded opacity-60" />
            <div className="h-4 w-8 bg-emerald-200 rounded opacity-60" />
            <div className="h-4 flex-1 bg-emerald-200 rounded opacity-60" />
          </div>

          {/* Spreadsheet Rows */}
          <div className="flex-1 space-y-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex gap-1">
                <div className="h-3 w-8 bg-slate-200 rounded opacity-50" />
                <div className="h-3 w-8 bg-slate-200 rounded opacity-50" />
                <div className="h-3 w-8 bg-slate-200 rounded opacity-50" />
                <div className="h-3 flex-1 bg-slate-200 rounded opacity-50" />
              </div>
            ))}
          </div>

          {/* Placeholder indicator */}
          <div className="h-6 bg-amber-100 rounded opacity-80 flex items-center justify-center">
            <span className="text-xs text-amber-600 font-mono">{'{{table:data}}'}</span>
          </div>
        </div>

        {/* Mapping Badge */}
        <div className="absolute top-3 left-3">
          <span className={clsx(
            'inline-flex items-center gap-1 px-2 py-1 backdrop-blur-sm text-xs font-medium rounded-full shadow-sm',
            report.mapped_count === report.placeholder_count && report.placeholder_count > 0
              ? 'bg-emerald-100 text-emerald-700'
              : 'bg-white/90 text-slate-700'
          )}>
            <Layers className="w-3 h-3" />
            {report.mapped_count}/{report.placeholder_count} mapped
          </span>
        </div>

        {/* Status Badge */}
        <div className="absolute top-3 right-3">
          {report.is_public ? (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
              <Globe className="w-3 h-3" />
              Shared
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 text-slate-600 text-xs font-medium rounded-full">
              <Lock className="w-3 h-3" />
              Private
            </span>
          )}
        </div>

        {/* Hover Overlay */}
        <div className="absolute inset-0 bg-emerald-600/0 group-hover:bg-emerald-600/10 transition-colors flex items-center justify-center opacity-0 group-hover:opacity-100">
          <span className="px-4 py-2 bg-white rounded-lg shadow-lg text-sm font-medium text-emerald-600">
            Open Report
          </span>
        </div>
      </div>

      {/* Card Content */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-slate-900 truncate group-hover:text-emerald-600 transition-colors">
              {report.name}
            </h3>
            {report.template_filename && (
              <p className="text-sm text-slate-500 truncate mt-0.5">
                Template: {report.template_filename}
              </p>
            )}
          </div>
          <div className="relative shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation()
                onMenuToggle()
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <MoreVertical className="w-5 h-5 text-slate-400" />
            </button>
            {isMenuOpen && (
              <ExcelDropdownMenu
                report={report}
                onToggle={onMenuToggle}
                onDelete={onDelete}
                onArchive={onArchive}
                onDuplicate={onDuplicate}
              />
            )}
          </div>
        </div>

        {/* Meta Info */}
        <div className="flex items-center gap-3 mt-4 pt-3 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {report.updated_at
              ? `Updated ${new Date(report.updated_at).toLocaleDateString()}`
              : `Created ${new Date(report.created_at).toLocaleDateString()}`}
          </span>
        </div>
      </div>
    </div>
  )
}

function ExcelDropdownMenu({
  report,
  onToggle,
  onDelete,
  onArchive,
  onDuplicate,
}: {
  report: ExcelTemplateReportListItem
  onToggle: () => void
  onDelete: () => void
  onArchive: () => void
  onDuplicate: () => void
}) {
  const navigate = useNavigate()

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); onToggle() }} />
      <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-50">
        <button
          onClick={(e) => {
            e.stopPropagation()
            navigate(`/excel-reports/${report.id}`)
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Eye className="w-4 h-4 text-slate-400" />
          View / Edit
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDuplicate()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Copy className="w-4 h-4 text-slate-400" />
          Duplicate
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            navigator.clipboard.writeText(window.location.origin + `/excel-reports/${report.id}`)
            onToggle()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Link2 className="w-4 h-4 text-slate-400" />
          Copy Link
        </button>
        <div className="my-1.5 border-t border-slate-100" />
        <button
          onClick={(e) => {
            e.stopPropagation()
            onArchive()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
        >
          <Archive className="w-4 h-4 text-slate-400" />
          {report.is_archived ? 'Restore' : 'Archive'}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete()
          }}
          className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
        >
          <Trash2 className="w-4 h-4" />
          Delete
        </button>
      </div>
    </>
  )
}
