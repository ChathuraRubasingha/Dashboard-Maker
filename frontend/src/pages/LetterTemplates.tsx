import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  FileText,
  Trash2,
  MoreHorizontal,
  X,
  Search,
  Loader2,
  Clock,
  LayoutGrid,
  List,
  Mail,
  Database,
  Copy,
  Pencil,
  Send,
  FileSignature,
  Sparkles,
  ChevronRight,
  Filter,
  SortAsc,
  Eye,
  BarChart3,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import type { LetterTemplateListItem } from '../types'

type ViewMode = 'grid' | 'list'
type SortBy = 'recent' | 'name' | 'placeholders'

export default function LetterTemplates() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [newTemplateDescription, setNewTemplateDescription] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortBy, setSortBy] = useState<SortBy>('recent')

  // Fetch templates
  const { data: templates = [], isLoading } = useQuery({
    queryKey: ['letter-templates'],
    queryFn: () => letterService.listTemplates(),
  })

  // Create template mutation
  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string }) =>
      letterService.createTemplate(data),
    onSuccess: (template) => {
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      setShowCreateModal(false)
      setNewTemplateName('')
      setNewTemplateDescription('')
      navigate(`/letters/${template.id}`)
    },
  })

  // Delete template mutation
  const deleteMutation = useMutation({
    mutationFn: (id: number) => letterService.deleteTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      setActiveMenu(null)
    },
  })

  // Duplicate template mutation
  const duplicateMutation = useMutation({
    mutationFn: (id: number) => letterService.duplicateTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      setActiveMenu(null)
    },
  })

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
        case 'placeholders':
          return b.placeholder_count - a.placeholder_count
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      }
    })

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

  const stats = {
    total: templates.length,
    withData: templates.filter(t => t.table_name).length,
    totalPlaceholders: templates.reduce((sum, t) => sum + t.placeholder_count, 0),
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30">
      {/* Hero Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
        <div className="absolute inset-0 opacity-30" style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(255,255,255,0.15) 1px, transparent 0)', backgroundSize: '24px 24px' }} />

        <div className="relative max-w-7xl mx-auto px-6 py-12">
          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-4 mb-4">
                <div className="p-3 bg-white/10 backdrop-blur-sm rounded-2xl">
                  <Mail className="w-8 h-8 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-white">Letter Templates</h1>
                  <p className="text-blue-100 mt-1">
                    Create personalized letters with dynamic data placeholders
                  </p>
                </div>
              </div>

              {/* Stats */}
              <div className="flex items-center gap-6 mt-8">
                <div className="flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-sm rounded-xl">
                  <FileText className="w-4 h-4 text-blue-200" />
                  <span className="text-white font-medium">{stats.total}</span>
                  <span className="text-blue-200 text-sm">templates</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-sm rounded-xl">
                  <Database className="w-4 h-4 text-blue-200" />
                  <span className="text-white font-medium">{stats.withData}</span>
                  <span className="text-blue-200 text-sm">with data source</span>
                </div>
                <div className="flex items-center gap-2 px-4 py-2 bg-white/10 backdrop-blur-sm rounded-xl">
                  <Sparkles className="w-4 h-4 text-blue-200" />
                  <span className="text-white font-medium">{stats.totalPlaceholders}</span>
                  <span className="text-blue-200 text-sm">placeholders</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-6 py-3 bg-white text-indigo-600 font-semibold rounded-xl hover:bg-blue-50 transition-all shadow-lg shadow-indigo-500/20 hover:shadow-xl hover:shadow-indigo-500/30 hover:-translate-y-0.5"
            >
              <Plus className="w-5 h-5" />
              New Template
            </button>
          </div>
        </div>
      </div>

      {/* Search and Filters Bar */}
      <div className="sticky top-0 z-20 bg-white/80 backdrop-blur-xl border-b border-gray-200/50">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            {/* Search */}
            <div className="relative flex-1 max-w-lg">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-12 pr-4 py-3 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all"
              />
            </div>

            {/* Sort */}
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortBy)}
                className="appearance-none pl-4 pr-10 py-3 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 text-sm font-medium text-gray-700 cursor-pointer"
              >
                <option value="recent">Most Recent</option>
                <option value="name">Name A-Z</option>
                <option value="placeholders">Most Placeholders</option>
              </select>
              <SortAsc className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            </div>

            {/* View Toggle */}
            <div className="flex items-center gap-1 p-1 bg-gray-100 rounded-xl">
              <button
                onClick={() => setViewMode('grid')}
                className={clsx(
                  'p-2.5 rounded-lg transition-all',
                  viewMode === 'grid'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={clsx(
                  'p-2.5 rounded-lg transition-all',
                  viewMode === 'list'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="relative">
              <div className="w-16 h-16 rounded-full border-4 border-blue-100" />
              <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
            </div>
            <p className="mt-4 text-gray-500">Loading templates...</p>
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="text-center py-24">
            <div className="w-24 h-24 bg-gradient-to-br from-blue-100 to-indigo-100 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-blue-100">
              <FileSignature className="w-12 h-12 text-blue-500" />
            </div>
            <h3 className="text-2xl font-bold text-gray-900 mb-3">
              {searchQuery ? 'No templates found' : 'Create your first template'}
            </h3>
            <p className="text-gray-500 mb-8 max-w-md mx-auto">
              {searchQuery
                ? 'Try adjusting your search query or create a new template'
                : 'Start by creating a letter template with dynamic placeholders for personalized communication'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-500/25"
              >
                <Plus className="w-5 h-5" />
                Create Template
              </button>
            )}
          </div>
        ) : viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTemplates.map((template) => (
              <TemplateCard
                key={template.id}
                template={template}
                isMenuOpen={activeMenu === template.id}
                onMenuToggle={() =>
                  setActiveMenu(activeMenu === template.id ? null : template.id)
                }
                onEdit={() => navigate(`/letters/${template.id}`)}
                onGenerate={() => navigate(`/letters/${template.id}/generate`)}
                onDuplicate={() => duplicateMutation.mutate(template.id)}
                onDelete={() => {
                  if (confirm('Are you sure you want to delete this template?')) {
                    deleteMutation.mutate(template.id)
                  }
                }}
                formatRelativeDate={formatRelativeDate}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTemplates.map((template) => (
              <TemplateListItem
                key={template.id}
                template={template}
                isMenuOpen={activeMenu === template.id}
                onMenuToggle={() =>
                  setActiveMenu(activeMenu === template.id ? null : template.id)
                }
                onEdit={() => navigate(`/letters/${template.id}`)}
                onGenerate={() => navigate(`/letters/${template.id}/generate`)}
                onDuplicate={() => duplicateMutation.mutate(template.id)}
                onDelete={() => {
                  if (confirm('Are you sure you want to delete this template?')) {
                    deleteMutation.mutate(template.id)
                  }
                }}
                formatRelativeDate={formatRelativeDate}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-lg transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="relative p-8 pb-0">
              <div className="absolute -top-12 left-1/2 -translate-x-1/2">
                <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-3xl flex items-center justify-center shadow-xl shadow-blue-500/30 rotate-3">
                  <FileSignature className="w-10 h-10 text-white" />
                </div>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="absolute top-4 right-4 p-2 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
              <div className="text-center pt-8">
                <h2 className="text-2xl font-bold text-gray-900">Create New Template</h2>
                <p className="text-gray-500 mt-2">Design a reusable letter with dynamic placeholders</p>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (newTemplateName.trim()) {
                  createMutation.mutate({
                    name: newTemplateName.trim(),
                    description: newTemplateDescription.trim() || undefined,
                  })
                }
              }}
              className="p-8 space-y-5"
            >
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Template Name
                </label>
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="e.g., Employment Confirmation Letter"
                  className="w-full px-4 py-3 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-gray-900 placeholder:text-gray-400"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Description <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <textarea
                  value={newTemplateDescription}
                  onChange={(e) => setNewTemplateDescription(e.target.value)}
                  placeholder="Brief description of the letter's purpose..."
                  rows={3}
                  className="w-full px-4 py-3 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 focus:bg-white transition-all text-gray-900 placeholder:text-gray-400 resize-none"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-3 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTemplateName.trim() || createMutation.isPending}
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-blue-500/25"
                >
                  {createMutation.isPending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Create Template
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// Modern Grid View Card Component
function TemplateCard({
  template,
  isMenuOpen,
  onMenuToggle,
  onEdit,
  onGenerate,
  onDuplicate,
  onDelete,
  formatRelativeDate,
}: {
  template: LetterTemplateListItem
  isMenuOpen: boolean
  onMenuToggle: () => void
  onEdit: () => void
  onGenerate: () => void
  onDuplicate: () => void
  onDelete: () => void
  formatRelativeDate: (date: string) => string
}) {
  return (
    <div className="group relative bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-xl hover:shadow-blue-500/10 hover:border-blue-200 transition-all duration-300 overflow-hidden">
      {/* Preview Area */}
      <div
        className="relative h-44 bg-gradient-to-br from-slate-50 to-blue-50 p-5 cursor-pointer"
        onClick={onEdit}
      >
        {/* Decorative Elements */}
        <div className="absolute top-4 right-4 w-20 h-20 bg-gradient-to-br from-blue-500/10 to-indigo-500/10 rounded-full blur-2xl" />

        {/* Letter Preview Mockup */}
        <div className="relative bg-white rounded-xl shadow-lg h-full p-4 flex flex-col gap-2 group-hover:scale-[1.02] transition-transform duration-300">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-500 flex items-center justify-center">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <div className="h-2 w-24 bg-gray-200 rounded-full" />
          </div>
          <div className="flex-1 space-y-1.5 mt-2">
            <div className="h-1.5 w-full bg-gray-100 rounded-full" />
            <div className="h-1.5 w-5/6 bg-gray-100 rounded-full" />
            <div className="h-1.5 w-4/6 bg-gray-100 rounded-full" />
          </div>
          <div className="h-2 w-20 bg-blue-100 rounded-full" />
        </div>

        {/* Badges */}
        <div className="absolute top-3 left-3 flex gap-2">
          {template.placeholder_count > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/90 backdrop-blur-sm text-blue-600 text-xs font-semibold rounded-lg shadow-sm">
              <Database className="w-3 h-3" />
              {template.placeholder_count}
            </span>
          )}
        </div>
      </div>

      {/* Card Content */}
      <div className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h3
              className="font-semibold text-gray-900 truncate cursor-pointer hover:text-blue-600 transition-colors"
              onClick={onEdit}
            >
              {template.name}
            </h3>
            {template.description ? (
              <p className="text-sm text-gray-500 line-clamp-2 mt-1">{template.description}</p>
            ) : (
              <p className="text-sm text-gray-400 italic mt-1">No description</p>
            )}
          </div>

          {/* Menu Button */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation()
                onMenuToggle()
              }}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <MoreHorizontal className="w-4 h-4 text-gray-400" />
            </button>

            {isMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={(e) => {
                    e.stopPropagation()
                    onMenuToggle()
                  }}
                />
                <div className="absolute right-0 top-10 w-52 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-50">
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onEdit()
                    }}
                    className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Pencil className="w-4 h-4 text-gray-400" />
                    Edit Template
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onGenerate()
                    }}
                    className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Send className="w-4 h-4 text-gray-400" />
                    Generate Letters
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDuplicate()
                    }}
                    className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                  >
                    <Copy className="w-4 h-4 text-gray-400" />
                    Duplicate
                  </button>
                  <div className="my-2 border-t border-gray-100" />
                  <button
                    onClick={(e) => {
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
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <Clock className="w-3.5 h-3.5" />
            {formatRelativeDate(template.created_at)}
          </div>

          <button
            onClick={onGenerate}
            className="flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all shadow-sm hover:shadow-md group"
          >
            <Send className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
            Generate
          </button>
        </div>
      </div>
    </div>
  )
}

// Modern List View Item Component
function TemplateListItem({
  template,
  isMenuOpen,
  onMenuToggle,
  onEdit,
  onGenerate,
  onDuplicate,
  onDelete,
  formatRelativeDate,
}: {
  template: LetterTemplateListItem
  isMenuOpen: boolean
  onMenuToggle: () => void
  onEdit: () => void
  onGenerate: () => void
  onDuplicate: () => void
  onDelete: () => void
  formatRelativeDate: (date: string) => string
}) {
  return (
    <div className="group bg-white rounded-xl border border-gray-100 hover:border-blue-200 hover:shadow-lg hover:shadow-blue-500/10 transition-all duration-300 p-4 flex items-center gap-4">
      {/* Icon */}
      <div
        className="w-14 h-14 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shrink-0 cursor-pointer group-hover:scale-105 transition-transform shadow-lg shadow-blue-500/20"
        onClick={onEdit}
      >
        <FileText className="w-6 h-6 text-white" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-3">
          <h3
            className="font-semibold text-gray-900 truncate cursor-pointer hover:text-blue-600 transition-colors"
            onClick={onEdit}
          >
            {template.name}
          </h3>
          {template.placeholder_count > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full shrink-0">
              <Database className="w-3 h-3" />
              {template.placeholder_count} fields
            </span>
          )}
        </div>
        <p className="text-sm text-gray-500 truncate mt-1">
          {template.description || 'No description'}
        </p>
      </div>

      {/* Date */}
      <div className="flex items-center gap-2 text-sm text-gray-400 shrink-0">
        <Clock className="w-4 h-4" />
        {formatRelativeDate(template.created_at)}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onEdit}
          className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors"
          title="Edit"
        >
          <Pencil className="w-4 h-4 text-gray-500" />
        </button>
        <button
          onClick={onGenerate}
          className="px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-sm font-semibold rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all flex items-center gap-2 shadow-sm"
        >
          <Send className="w-3.5 h-3.5" />
          Generate
        </button>

        {/* Menu */}
        <div className="relative">
          <button
            onClick={(e) => {
              e.stopPropagation()
              onMenuToggle()
            }}
            className="p-2.5 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <MoreHorizontal className="w-4 h-4 text-gray-500" />
          </button>

          {isMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={(e) => {
                  e.stopPropagation()
                  onMenuToggle()
                }}
              />
              <div className="absolute right-0 top-12 w-48 bg-white rounded-xl shadow-xl border border-gray-100 py-2 z-50">
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDuplicate()
                  }}
                  className="flex items-center gap-3 w-full px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <Copy className="w-4 h-4 text-gray-400" />
                  Duplicate
                </button>
                <div className="my-1 border-t border-gray-100" />
                <button
                  onClick={(e) => {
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
          )}
        </div>
      </div>
    </div>
  )
}
