/**
 * ExcelTemplates Page
 *
 * List page for Excel templates with drag-and-drop upload.
 * Uses ListPageLayout for consistent styling with other list pages.
 */

import { useState, useRef, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  FileSpreadsheet,
  Upload,
  Trash2,
  FileText,
  MoreVertical,
  X,
  Check,
  Loader2,
  CloudUpload,
  Sparkles,
  Clock,
  ArrowRight,
  FolderOpen,
  CheckCircle,
  AlertCircle,
  Calendar,
  Type,
} from 'lucide-react'
import clsx from 'clsx'
import { excelService } from '../services/excelService'
import {
  ListPageLayout,
  ListPageToolbar,
  ListPageSkeleton,
  type ViewMode,
  type SortOption,
  type SortOptionConfig,
  type StatItem,
} from '../components/composite/ListPageLayout'
import type { ExcelTemplateListItem } from '../types'

// Custom sort options for excel templates
const sortOptions: SortOptionConfig[] = [
  { value: 'updated', label: 'Most Recent', icon: Clock },
  { value: 'name', label: 'Name A-Z', icon: Type },
]

export default function ExcelTemplates() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const dropZoneRef = useRef<HTMLDivElement>(null)

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [newTemplateDescription, setNewTemplateDescription] = useState('')
  const [uploadingTemplateId, setUploadingTemplateId] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortBy, setSortBy] = useState<SortOption>('updated')
  const [isDragging, setIsDragging] = useState(false)
  const [showQuickUpload, setShowQuickUpload] = useState(false)
  const [quickUploadFile, setQuickUploadFile] = useState<File | null>(null)

  // Fetch templates
  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['excel-templates'],
    queryFn: () => excelService.listTemplates(),
  })

  // Create template mutation
  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string }) =>
      excelService.createTemplate(data),
    onSuccess: (template) => {
      queryClient.invalidateQueries({ queryKey: ['excel-templates'] })
      setShowCreateModal(false)
      setNewTemplateName('')
      setNewTemplateDescription('')
      setUploadingTemplateId(template.id)
      setTimeout(() => fileInputRef.current?.click(), 100)
    },
  })

  // Quick create with file
  const quickCreateMutation = useMutation({
    mutationFn: async ({ name, file }: { name: string; file: File }) => {
      const template = await excelService.createTemplate({ name })
      await excelService.uploadTemplateFile(template.id, file)
      return template
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['excel-templates'] })
      setShowQuickUpload(false)
      setQuickUploadFile(null)
    },
  })

  // Upload file mutation
  const uploadMutation = useMutation({
    mutationFn: ({ templateId, file }: { templateId: number; file: File }) =>
      excelService.uploadTemplateFile(templateId, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['excel-templates'] })
      setUploadingTemplateId(null)
    },
    onError: () => {
      setUploadingTemplateId(null)
    },
  })

  // Delete template mutation
  const deleteMutation = useMutation({
    mutationFn: (id: number) => excelService.deleteTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['excel-templates'] })
      setActiveMenu(null)
    },
  })

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file && uploadingTemplateId) {
      uploadMutation.mutate({ templateId: uploadingTemplateId, file })
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = ''
    }
  }

  const handleUploadClick = (templateId: number) => {
    setUploadingTemplateId(templateId)
    setActiveMenu(null)
    setTimeout(() => fileInputRef.current?.click(), 100)
  }

  // Drag and drop handlers
  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.target === dropZoneRef.current) {
      setIsDragging(false)
    }
  }, [])

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)

    const file = e.dataTransfer.files?.[0]
    if (file && (file.name.endsWith('.xlsx') || file.name.endsWith('.xls'))) {
      setQuickUploadFile(file)
      setShowQuickUpload(true)
    }
  }, [])

  // Filter and sort templates
  const filteredTemplates = templates
    .filter(
      (t) =>
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()))
    )
    .sort((a, b) => {
      switch (sortBy) {
        case 'name':
          return a.name.localeCompare(b.name)
        case 'updated':
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
    })

  const templatesWithFiles = filteredTemplates.filter((t) => t.file_name)
  const templatesWithoutFiles = filteredTemplates.filter((t) => !t.file_name)

  const formatRelativeDate = (dateStr: string) => {
    const date = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    const days = Math.floor(diff / (1000 * 60 * 60 * 24))

    if (days === 0) return 'Today'
    if (days === 1) return 'Yesterday'
    if (days < 7) return `${days} days ago`
    if (days < 30) return `${Math.floor(days / 7)} weeks ago`
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  // Stats for ListPageLayout
  const stats: StatItem[] = [
    { label: 'Total Templates', value: templates.length, icon: <FileSpreadsheet className="w-5 h-5" />, color: 'green' },
    { label: 'Ready', value: templatesWithFiles.length, icon: <CheckCircle className="w-5 h-5" />, color: 'emerald' },
    { label: 'Pending Upload', value: templatesWithoutFiles.length, icon: <AlertCircle className="w-5 h-5" />, color: 'amber' },
  ]

  // Render content
  const renderContent = () => {
    if (isLoading) {
      return <ListPageSkeleton viewMode={viewMode} count={6} />
    }

    if (filteredTemplates.length === 0) {
      return (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200">
          <div className="max-w-md mx-auto">
            <div className="relative mb-8">
              <div className="w-32 h-32 bg-gradient-to-br from-green-100 to-emerald-100 rounded-3xl mx-auto flex items-center justify-center">
                <FileSpreadsheet className="w-16 h-16 text-green-500" />
              </div>
              <div className="absolute -bottom-2 -right-2 w-12 h-12 bg-amber-100 rounded-xl flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-amber-500" />
              </div>
            </div>

            <h3 className="text-2xl font-bold text-slate-900 mb-3">
              {searchQuery ? 'No templates found' : 'Create your first template'}
            </h3>
            <p className="text-slate-500 mb-8 text-lg">
              {searchQuery
                ? `No templates match "${searchQuery}". Try a different search.`
                : 'Upload an Excel file to use as a template for automated reports. Drag & drop or click to upload.'}
            </p>

            {!searchQuery && (
              <div className="flex flex-col sm:flex-row gap-4 justify-center">
                <button
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-green-600 text-white font-semibold rounded-xl hover:bg-green-700 transition-all shadow-lg hover:shadow-xl"
                >
                  <Upload className="w-5 h-5" />
                  Upload Template
                </button>
                <button
                  onClick={() => navigate('/reports')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition-all"
                >
                  <FolderOpen className="w-5 h-5" />
                  View Reports
                </button>
              </div>
            )}
          </div>
        </div>
      )
    }

    return (
      <div className="space-y-8">
        {/* Ready Templates */}
        {templatesWithFiles.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-2 h-2 bg-green-500 rounded-full" />
              <h2 className="text-lg font-semibold text-slate-900">
                Ready to Use ({templatesWithFiles.length})
              </h2>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {templatesWithFiles.map((template) => (
                  <TemplateCardGrid
                    key={template.id}
                    template={template}
                    isUploading={uploadingTemplateId === template.id && uploadMutation.isPending}
                    isMenuOpen={activeMenu === template.id}
                    onMenuToggle={() => setActiveMenu(activeMenu === template.id ? null : template.id)}
                    onUpload={() => handleUploadClick(template.id)}
                    onDelete={() => deleteMutation.mutate(template.id)}
                    onCreateReport={() => navigate(`/excel-reports/new?template=${template.id}`)}
                    formatRelativeDate={formatRelativeDate}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {templatesWithFiles.map((template) => (
                  <TemplateCardList
                    key={template.id}
                    template={template}
                    isUploading={uploadingTemplateId === template.id && uploadMutation.isPending}
                    isMenuOpen={activeMenu === template.id}
                    onMenuToggle={() => setActiveMenu(activeMenu === template.id ? null : template.id)}
                    onUpload={() => handleUploadClick(template.id)}
                    onDelete={() => deleteMutation.mutate(template.id)}
                    onCreateReport={() => navigate(`/excel-reports/new?template=${template.id}`)}
                    formatRelativeDate={formatRelativeDate}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pending Templates */}
        {templatesWithoutFiles.length > 0 && (
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-2 h-2 bg-amber-500 rounded-full" />
              <h2 className="text-lg font-semibold text-slate-500">
                Pending Upload ({templatesWithoutFiles.length})
              </h2>
            </div>

            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {templatesWithoutFiles.map((template) => (
                  <TemplateCardGrid
                    key={template.id}
                    template={template}
                    isUploading={uploadingTemplateId === template.id && uploadMutation.isPending}
                    isMenuOpen={activeMenu === template.id}
                    onMenuToggle={() => setActiveMenu(activeMenu === template.id ? null : template.id)}
                    onUpload={() => handleUploadClick(template.id)}
                    onDelete={() => deleteMutation.mutate(template.id)}
                    onCreateReport={() => navigate(`/excel-reports/new?template=${template.id}`)}
                    formatRelativeDate={formatRelativeDate}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {templatesWithoutFiles.map((template) => (
                  <TemplateCardList
                    key={template.id}
                    template={template}
                    isUploading={uploadingTemplateId === template.id && uploadMutation.isPending}
                    isMenuOpen={activeMenu === template.id}
                    onMenuToggle={() => setActiveMenu(activeMenu === template.id ? null : template.id)}
                    onUpload={() => handleUploadClick(template.id)}
                    onDelete={() => deleteMutation.mutate(template.id)}
                    onCreateReport={() => navigate(`/excel-reports/new?template=${template.id}`)}
                    formatRelativeDate={formatRelativeDate}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <div
      ref={dropZoneRef}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Drag Overlay */}
      {isDragging && (
        <div className="fixed inset-0 bg-green-500/20 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white rounded-3xl shadow-2xl p-12 text-center max-w-md mx-4">
            <div className="w-20 h-20 bg-green-100 rounded-2xl flex items-center justify-center mx-auto mb-6 animate-bounce">
              <CloudUpload className="w-10 h-10 text-green-600" />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 mb-2">Drop your Excel file</h3>
            <p className="text-slate-500">Release to create a new template from this file</p>
          </div>
        </div>
      )}

      <ListPageLayout
        theme="excel"
        title="Excel Templates"
        description="Upload Excel templates and connect them to your data sources for automated report generation"
        icon={<FileSpreadsheet className="w-6 h-6" />}
        primaryAction={{
          label: 'New Template',
          icon: <Plus className="w-5 h-5" />,
          onClick: () => setShowCreateModal(true),
        }}
        stats={stats}
        toolbar={
          <ListPageToolbar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Search templates..."
            sortValue={sortBy}
            onSortChange={setSortBy}
            sortOptions={sortOptions}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            focusColor="green"
          />
        }
      >
        {renderContent()}
      </ListPageLayout>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* Create Template Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-green-600 to-emerald-600 p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white/20 rounded-lg">
                    <FileSpreadsheet className="w-6 h-6 text-white" />
                  </div>
                  <h2 className="text-xl font-semibold text-white">New Template</h2>
                </div>
                <button
                  onClick={() => setShowCreateModal(false)}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>

            {/* Content */}
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Template Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="e.g., Monthly Sales Report"
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent text-lg"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Description <span className="text-slate-400">(optional)</span>
                </label>
                <textarea
                  value={newTemplateDescription}
                  onChange={(e) => setNewTemplateDescription(e.target.value)}
                  placeholder="Describe what this template is for..."
                  rows={3}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
                />
              </div>

              {/* Info Box */}
              <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex gap-3">
                <div className="p-1.5 bg-green-100 rounded-lg h-fit">
                  <Sparkles className="w-4 h-4 text-green-600" />
                </div>
                <div className="text-sm">
                  <p className="font-medium text-green-800">After creating, you'll upload an Excel file</p>
                  <p className="text-green-600 mt-0.5">The file will be parsed to detect sheets and structure</p>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-5 py-2.5 text-slate-700 hover:bg-slate-200 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  createMutation.mutate({
                    name: newTemplateName,
                    description: newTemplateDescription || undefined,
                  })
                }
                disabled={!newTemplateName.trim() || createMutation.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {createMutation.isPending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Check className="w-5 h-5" />
                    Create & Upload
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Upload Modal */}
      {showQuickUpload && quickUploadFile && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg mx-4 overflow-hidden">
            <div className="bg-gradient-to-r from-green-600 to-emerald-600 p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-white/20 rounded-lg">
                    <CloudUpload className="w-6 h-6 text-white" />
                  </div>
                  <h2 className="text-xl font-semibold text-white">Quick Upload</h2>
                </div>
                <button
                  onClick={() => {
                    setShowQuickUpload(false)
                    setQuickUploadFile(null)
                  }}
                  className="p-2 hover:bg-white/20 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-white" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5">
              {/* File Preview */}
              <div className="bg-slate-50 rounded-xl p-4 flex items-center gap-4">
                <div className="w-14 h-14 bg-green-100 rounded-xl flex items-center justify-center">
                  <FileSpreadsheet className="w-7 h-7 text-green-600" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-slate-900 truncate">{quickUploadFile.name}</p>
                  <p className="text-sm text-slate-500">
                    {(quickUploadFile.size / 1024).toFixed(1)} KB
                  </p>
                </div>
                <div className="p-2 bg-green-100 rounded-full">
                  <Check className="w-5 h-5 text-green-600" />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">
                  Template Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newTemplateName || quickUploadFile.name.replace(/\.(xlsx|xls)$/i, '')}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-green-500 focus:border-transparent text-lg"
                  autoFocus
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => {
                  setShowQuickUpload(false)
                  setQuickUploadFile(null)
                }}
                className="px-5 py-2.5 text-slate-700 hover:bg-slate-200 rounded-xl font-medium transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  quickCreateMutation.mutate({
                    name: newTemplateName || quickUploadFile.name.replace(/\.(xlsx|xls)$/i, ''),
                    file: quickUploadFile,
                  })
                }
                disabled={quickCreateMutation.isPending}
                className="flex items-center gap-2 px-5 py-2.5 bg-green-600 text-white rounded-xl font-semibold hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {quickCreateMutation.isPending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    Create Template
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// Grid View Card
function TemplateCardGrid({
  template,
  isUploading,
  isMenuOpen,
  onMenuToggle,
  onUpload,
  onDelete,
  onCreateReport,
  formatRelativeDate,
}: {
  template: ExcelTemplateListItem
  isUploading: boolean
  isMenuOpen: boolean
  onMenuToggle: () => void
  onUpload: () => void
  onDelete: () => void
  onCreateReport: () => void
  formatRelativeDate: (date: string) => string
}) {
  const hasFile = !!template.file_name

  return (
    <div
      className={clsx(
        'group bg-white rounded-2xl border overflow-hidden transition-all hover:shadow-lg flex flex-col h-full',
        hasFile ? 'border-slate-200 hover:border-green-300' : 'border-dashed border-slate-300 hover:border-green-400'
      )}
    >
      {/* Preview Area */}
      <div
        className={clsx(
          'h-40 relative overflow-hidden rounded-t-2xl',
          hasFile
            ? 'bg-gradient-to-br from-green-50 via-emerald-50 to-teal-50'
            : 'bg-gradient-to-br from-slate-50 to-slate-100'
        )}
      >
        {hasFile ? (
          <>
            {/* Spreadsheet Preview Pattern */}
            <div className="absolute inset-4 flex flex-col gap-2">
              {/* Header Row */}
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-5 flex-1 bg-green-200/60 rounded" />
                ))}
              </div>
              {/* Data Rows */}
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="flex gap-1">
                  {[1, 2, 3, 4].map((col) => (
                    <div key={col} className="h-4 flex-1 bg-slate-200/50 rounded" />
                  ))}
                </div>
              ))}
            </div>

            {/* Status Badge */}
            <div className="absolute top-3 left-3">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                <Check className="w-3 h-3" />
                Ready
              </span>
            </div>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <div className="w-16 h-16 bg-slate-200 rounded-xl flex items-center justify-center mb-3">
              <Upload className="w-8 h-8 text-slate-400" />
            </div>
            <span className="text-sm text-slate-500">No file uploaded</span>
          </div>
        )}

        {/* Hover Overlay */}
        {hasFile && (
          <div
            onClick={onCreateReport}
            className="absolute inset-0 bg-green-600/0 group-hover:bg-green-600/10 transition-all flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer"
          >
            <span className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl shadow-lg text-sm font-medium text-green-600">
              Create Report
              <ArrowRight className="w-4 h-4" />
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex-1 flex flex-col">
        {/* Title Row with Menu Button */}
        <div className="flex items-start gap-2">
          <h3 className="font-semibold text-slate-900 truncate group-hover:text-green-600 transition-colors flex-1">
            {template.name}
          </h3>
          {/* Menu Button */}
          <div className="relative shrink-0">
            <button
              onClick={(e) => {
                e.stopPropagation()
                e.preventDefault()
                onMenuToggle()
              }}
              onMouseDown={(e) => e.stopPropagation()}
              className="p-1.5 hover:bg-slate-100 rounded-lg transition-all"
            >
              <MoreVertical className="w-4 h-4 text-slate-500" />
            </button>

            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0"
                  style={{ zIndex: 9998 }}
                  onClick={(e) => {
                    e.stopPropagation()
                    onMenuToggle()
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                />
                <div
                  className="absolute right-0 top-8 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5"
                  style={{ zIndex: 9999 }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  {hasFile && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        onCreateReport()
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                    >
                      <FileText className="w-4 h-4 text-slate-400" />
                      Create Report
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onUpload()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Upload className="w-4 h-4 text-slate-400" />
                    {hasFile ? 'Replace File' : 'Upload File'}
                  </button>
                  <div className="my-1 border-t border-slate-100" />
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDelete()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete Template
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* File name */}
        <div className="h-5 mt-0.5">
          {template.file_name && (
            <p className="text-sm text-slate-500 truncate">{template.file_name}</p>
          )}
        </div>

        {/* Description */}
        <div className="h-10 mt-2">
          {template.description && (
            <p className="text-sm text-slate-500 line-clamp-2">{template.description}</p>
          )}
        </div>

        {/* Meta */}
        <div className="flex items-center gap-3 mt-auto pt-3 border-t border-slate-100">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Calendar className="w-3.5 h-3.5" />
            {formatRelativeDate(template.created_at)}
          </span>
        </div>
      </div>

      {/* Action Button */}
      <div className="px-4 pb-4 mt-auto">
        {isUploading ? (
          <div className="flex items-center justify-center gap-2 py-3 text-green-600">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="font-medium">Uploading...</span>
          </div>
        ) : hasFile ? (
          <button
            onClick={onCreateReport}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-green-600 to-emerald-600 text-white font-semibold rounded-xl hover:from-green-700 hover:to-emerald-700 transition-all shadow-sm hover:shadow-md"
          >
            <Sparkles className="w-4 h-4" />
            Create Report
          </button>
        ) : (
          <button
            onClick={onUpload}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-slate-300 text-slate-600 font-medium rounded-xl hover:border-green-500 hover:text-green-600 hover:bg-green-50 transition-all"
          >
            <Upload className="w-4 h-4" />
            Upload Excel File
          </button>
        )}
      </div>
    </div>
  )
}

// List View Card
function TemplateCardList({
  template,
  isUploading,
  isMenuOpen,
  onMenuToggle,
  onUpload,
  onDelete,
  onCreateReport,
  formatRelativeDate,
}: {
  template: ExcelTemplateListItem
  isUploading: boolean
  isMenuOpen: boolean
  onMenuToggle: () => void
  onUpload: () => void
  onDelete: () => void
  onCreateReport: () => void
  formatRelativeDate: (date: string) => string
}) {
  const hasFile = !!template.file_name

  return (
    <div
      className={clsx(
        'group flex items-center gap-4 bg-white rounded-xl border p-4 transition-all hover:shadow-md',
        hasFile ? 'border-slate-200 hover:border-green-300' : 'border-dashed border-slate-300'
      )}
    >
      {/* Icon */}
      <div
        className={clsx(
          'w-14 h-14 rounded-xl flex items-center justify-center shrink-0',
          hasFile
            ? 'bg-gradient-to-br from-green-500 to-emerald-600'
            : 'bg-slate-100'
        )}
      >
        <FileSpreadsheet className={clsx('w-7 h-7', hasFile ? 'text-white' : 'text-slate-400')} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-slate-900 truncate group-hover:text-green-600 transition-colors">
            {template.name}
          </h3>
          {hasFile ? (
            <span className="shrink-0 px-2 py-0.5 bg-green-100 text-green-700 text-xs font-medium rounded-full">
              Ready
            </span>
          ) : (
            <span className="shrink-0 px-2 py-0.5 bg-amber-100 text-amber-700 text-xs font-medium rounded-full">
              Pending
            </span>
          )}
        </div>
        {template.file_name && (
          <p className="text-sm text-slate-500 truncate mt-0.5">{template.file_name}</p>
        )}
        <div className="flex items-center gap-4 mt-1 text-xs text-slate-400">
          <span className="flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5" />
            {formatRelativeDate(template.created_at)}
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        {isUploading ? (
          <div className="flex items-center gap-2 text-green-600">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm font-medium">Uploading...</span>
          </div>
        ) : hasFile ? (
          <button
            onClick={onCreateReport}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-all"
          >
            <Sparkles className="w-4 h-4" />
            Create Report
          </button>
        ) : (
          <button
            onClick={onUpload}
            className="flex items-center gap-2 px-4 py-2 border border-slate-300 text-slate-600 font-medium rounded-lg hover:border-green-500 hover:text-green-600 transition-all"
          >
            <Upload className="w-4 h-4" />
            Upload
          </button>
        )}

        <div className="relative">
          <button
            onClick={(e) => {
              e.stopPropagation()
              e.preventDefault()
              onMenuToggle()
            }}
            onMouseDown={(e) => e.stopPropagation()}
            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
          >
            <MoreVertical className="w-5 h-5 text-slate-400" />
          </button>

          {isMenuOpen && (
            <>
              <div
                className="fixed inset-0"
                style={{ zIndex: 9998 }}
                onClick={(e) => {
                  e.stopPropagation()
                  onMenuToggle()
                }}
                onMouseDown={(e) => e.stopPropagation()}
              />
              <div
                className="absolute right-0 top-10 w-48 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5"
                style={{ zIndex: 9999 }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {hasFile && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onCreateReport()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="w-4 h-4 text-slate-400" />
                    Create Report
                  </button>
                )}
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onUpload()
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="w-4 h-4 text-slate-400" />
                  {hasFile ? 'Replace File' : 'Upload File'}
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDelete()
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" />
                  Delete Template
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
