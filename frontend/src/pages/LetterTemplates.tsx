import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  Plus,
  FileText,
  Trash2,
  MoreVertical,
  X,
  Search,
  Loader2,
  Clock,
  Grid3X3,
  List,
  Mail,
  Database,
  Copy,
  Edit3,
  Send,
  FileSignature,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import type { LetterTemplateListItem } from '../types'

type ViewMode = 'grid' | 'list'

export default function LetterTemplates() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newTemplateName, setNewTemplateName] = useState('')
  const [newTemplateDescription, setNewTemplateDescription] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeMenu, setActiveMenu] = useState<number | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')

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
      // Navigate to the letter builder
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

  const filteredTemplates = templates.filter(
    (t) =>
      t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()))
  )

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

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
                <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl">
                  <Mail className="w-6 h-6 text-white" />
                </div>
                Letter Templates
              </h1>
              <p className="mt-1 text-gray-500">
                Create and manage letter templates with database placeholders
              </p>
            </div>

            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-500/25 hover:shadow-xl hover:shadow-blue-500/30"
            >
              <Plus className="w-5 h-5" />
              New Template
            </button>
          </div>

          {/* Search and View Toggle */}
          <div className="flex items-center gap-4 mt-6">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search templates..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            <div className="flex items-center gap-1 bg-gray-100 p-1 rounded-lg">
              <button
                onClick={() => setViewMode('grid')}
                className={clsx(
                  'p-2 rounded-md transition-all',
                  viewMode === 'grid'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={clsx(
                  'p-2 rounded-md transition-all',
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
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <FileSignature className="w-10 h-10 text-gray-400" />
            </div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">
              {searchQuery ? 'No templates found' : 'No letter templates yet'}
            </h3>
            <p className="text-gray-500 mb-6">
              {searchQuery
                ? 'Try adjusting your search query'
                : 'Create your first letter template to get started'}
            </p>
            {!searchQuery && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors"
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
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="flex items-center justify-between p-6 border-b border-gray-100">
              <h2 className="text-xl font-bold text-gray-900">New Letter Template</h2>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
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
              className="p-6 space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="e.g., Employment Confirmation Letter"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description (optional)
                </label>
                <textarea
                  value={newTemplateDescription}
                  onChange={(e) => setNewTemplateDescription(e.target.value)}
                  placeholder="Brief description of the letter's purpose"
                  rows={3}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newTemplateName.trim() || createMutation.isPending}
                  className="flex-1 px-4 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {createMutation.isPending ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

// Grid View Card Component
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
    <div className="group bg-white rounded-2xl shadow-sm border border-gray-200 hover:shadow-lg hover:border-blue-200 transition-all overflow-hidden flex flex-col">
      {/* Preview Area */}
      <div className="relative h-40 bg-gradient-to-br from-blue-50 to-indigo-50 p-4">
        {/* Letter Preview Mockup */}
        <div className="bg-white rounded-lg shadow-sm h-full p-3 flex flex-col gap-2">
          <div className="h-2 w-1/3 bg-gray-200 rounded" />
          <div className="h-2 w-2/3 bg-gray-100 rounded" />
          <div className="h-2 w-1/2 bg-gray-100 rounded" />
          <div className="flex-1" />
          <div className="h-2 w-full bg-gray-100 rounded" />
          <div className="h-2 w-full bg-gray-100 rounded" />
          <div className="h-2 w-3/4 bg-gray-100 rounded" />
        </div>

        {/* Placeholder Badge */}
        {template.placeholder_count > 0 && (
          <div className="absolute top-3 left-3">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded-full">
              <Database className="w-3 h-3" />
              {template.placeholder_count} placeholder{template.placeholder_count > 1 ? 's' : ''}
            </span>
          </div>
        )}

        {/* Data Source Badge */}
        {template.table_name && (
          <div className="absolute bottom-3 left-3">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-100 text-indigo-700 text-xs font-medium rounded-full">
              {template.table_name}
            </span>
          </div>
        )}
      </div>

      {/* Card Content */}
      <div className="p-4 flex-1 flex flex-col">
        {/* Title Row with Menu Button */}
        <div className="flex items-start gap-2">
          <h3 className="font-semibold text-gray-900 truncate group-hover:text-blue-600 transition-colors flex-1">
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
              className="p-1.5 hover:bg-gray-100 rounded-lg transition-all"
            >
              <MoreVertical className="w-4 h-4 text-gray-500" />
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
                  className="absolute right-0 top-8 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5"
                  style={{ zIndex: 9999 }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onEdit()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Edit3 className="w-4 h-4 text-gray-400" />
                    Edit Template
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onGenerate()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    <Send className="w-4 h-4 text-gray-400" />
                    Generate Letters
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDuplicate()
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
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

        {/* Description */}
        <div className="h-10 mt-2">
          {template.description && (
            <p className="text-sm text-gray-500 line-clamp-2">{template.description}</p>
          )}
        </div>

        {/* Meta */}
        <div className="flex items-center gap-3 mt-auto pt-3 border-t border-gray-100">
          <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">
            <Clock className="w-3.5 h-3.5" />
            {formatRelativeDate(template.created_at)}
          </span>
        </div>
      </div>

      {/* Action Button */}
      <div className="px-4 pb-4 mt-auto">
        <button
          onClick={onGenerate}
          className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-sm hover:shadow-md"
        >
          <Send className="w-4 h-4" />
          Generate Letters
        </button>
      </div>
    </div>
  )
}

// List View Item Component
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
    <div className="group bg-white rounded-xl shadow-sm border border-gray-200 hover:shadow-md hover:border-blue-200 transition-all p-4 flex items-center gap-4">
      {/* Icon */}
      <div className="w-12 h-12 bg-gradient-to-br from-blue-100 to-indigo-100 rounded-xl flex items-center justify-center shrink-0">
        <FileText className="w-6 h-6 text-blue-600" />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-gray-900 truncate group-hover:text-blue-600 transition-colors">
            {template.name}
          </h3>
          {template.placeholder_count > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 text-blue-700 text-xs font-medium rounded-full shrink-0">
              <Database className="w-3 h-3" />
              {template.placeholder_count}
            </span>
          )}
          {template.table_name && (
            <span className="inline-flex items-center px-2 py-0.5 bg-indigo-100 text-indigo-700 text-xs font-medium rounded-full shrink-0">
              {template.table_name}
            </span>
          )}
        </div>
        {template.description && (
          <p className="text-sm text-gray-500 truncate mt-0.5">{template.description}</p>
        )}
      </div>

      {/* Date */}
      <div className="text-sm text-gray-400 shrink-0">
        {formatRelativeDate(template.created_at)}
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onEdit}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          title="Edit"
        >
          <Edit3 className="w-4 h-4 text-gray-500" />
        </button>
        <button
          onClick={onGenerate}
          className="px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5"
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
            onMouseDown={(e) => e.stopPropagation()}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <MoreVertical className="w-4 h-4 text-gray-500" />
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
                className="absolute right-0 top-10 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1.5"
                style={{ zIndex: 9999 }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <button
                  onClick={(e) => {
                    e.stopPropagation()
                    onDuplicate()
                  }}
                  onMouseDown={(e) => e.stopPropagation()}
                  className="flex items-center gap-2.5 w-full px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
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
