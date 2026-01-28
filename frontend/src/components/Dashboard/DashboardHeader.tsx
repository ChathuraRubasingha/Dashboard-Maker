import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Save,
  Edit3,
  Eye,
  Share2,
  LayoutGrid,
  Clock,
  Check,
  X,
  Maximize2,
  MoreHorizontal,
  Copy,
  Trash2,
  Pencil,
} from 'lucide-react'
import clsx from 'clsx'
import type { Dashboard } from '../../types'

interface DashboardHeaderProps {
  dashboard: Dashboard
  isEditing: boolean
  hasUnsavedChanges: boolean
  isSaving: boolean
  isFullscreen: boolean
  onSave: () => void
  onToggleEdit: () => void
  onToggleFullscreen: () => void
  onShare?: () => void
  onUpdateTitle?: (title: string) => void
  onDelete?: () => void
  onDuplicate?: () => void
}

export default function DashboardHeader({
  dashboard,
  isEditing,
  hasUnsavedChanges,
  isSaving,
  isFullscreen,
  onSave,
  onToggleEdit,
  onToggleFullscreen,
  onShare,
  onUpdateTitle,
  onDelete,
  onDuplicate,
}: DashboardHeaderProps) {
  const navigate = useNavigate()
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [titleValue, setTitleValue] = useState(dashboard.name)
  const [showDropdown, setShowDropdown] = useState(false)
  const titleInputRef = useRef<HTMLInputElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Focus input when editing title
  useEffect(() => {
    if (isEditingTitle && titleInputRef.current) {
      titleInputRef.current.focus()
      titleInputRef.current.select()
    }
  }, [isEditingTitle])

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleTitleSubmit = () => {
    if (titleValue.trim() && titleValue !== dashboard.name) {
      onUpdateTitle?.(titleValue.trim())
    } else {
      setTitleValue(dashboard.name)
    }
    setIsEditingTitle(false)
  }

  const handleTitleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleTitleSubmit()
    } else if (e.key === 'Escape') {
      setTitleValue(dashboard.name)
      setIsEditingTitle(false)
    }
  }

  const handleShare = () => {
    if (onShare) {
      onShare()
    } else {
      // Default: copy link to clipboard
      navigator.clipboard.writeText(window.location.href)
      // Show toast (would need toast context)
    }
  }

  return (
    <div
      className={clsx(
        'sticky top-0 z-30 bg-white/80 backdrop-blur-xl border-b border-gray-200/80',
        isFullscreen && 'bg-white'
      )}
    >
      <div className="flex items-center justify-between h-16 px-4 lg:px-6">
        {/* Left side */}
        <div className="flex items-center gap-4">
          {!isFullscreen && (
            <button
              onClick={() => navigate('/dashboards')}
              className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors group"
            >
              <ArrowLeft className="w-5 h-5 text-gray-500 group-hover:text-gray-700" />
            </button>
          )}

          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl">
              <LayoutGrid className="w-5 h-5 text-white" />
            </div>

            <div>
              {/* Editable title */}
              {isEditingTitle ? (
                <div className="flex items-center gap-2">
                  <input
                    ref={titleInputRef}
                    type="text"
                    value={titleValue}
                    onChange={(e) => setTitleValue(e.target.value)}
                    onBlur={handleTitleSubmit}
                    onKeyDown={handleTitleKeyDown}
                    className="text-lg font-semibold text-gray-900 bg-transparent border-b-2 border-blue-500 focus:outline-none px-0 py-0"
                    style={{ width: `${Math.max(titleValue.length, 10)}ch` }}
                  />
                  <button
                    onClick={handleTitleSubmit}
                    className="p-1 hover:bg-gray-100 rounded"
                  >
                    <Check className="w-4 h-4 text-emerald-600" />
                  </button>
                  <button
                    onClick={() => {
                      setTitleValue(dashboard.name)
                      setIsEditingTitle(false)
                    }}
                    className="p-1 hover:bg-gray-100 rounded"
                  >
                    <X className="w-4 h-4 text-gray-500" />
                  </button>
                </div>
              ) : (
                <h1
                  className={clsx(
                    'text-lg font-semibold text-gray-900',
                    isEditing && 'cursor-pointer hover:bg-gray-100 px-2 py-1 -mx-2 -my-1 rounded-lg transition-colors'
                  )}
                  onClick={() => isEditing && setIsEditingTitle(true)}
                  title={isEditing ? 'Click to edit title' : undefined}
                >
                  {dashboard.name}
                  {isEditing && (
                    <Pencil className="w-3.5 h-3.5 text-gray-400 inline ml-2" />
                  )}
                </h1>
              )}

              <div className="flex items-center gap-2 text-xs text-gray-500">
                <Clock className="w-3 h-3" />
                <span>
                  {dashboard.updated_at
                    ? `Last edited ${new Date(dashboard.updated_at).toLocaleDateString()}`
                    : 'Just now'}
                </span>
                <span className="text-gray-300">|</span>
                <span>{dashboard.cards.length} cards</span>
              </div>
            </div>

            {/* Unsaved changes indicator */}
            {hasUnsavedChanges && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium rounded-lg">
                <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                Unsaved changes
              </div>
            )}
          </div>
        </div>

        {/* Right side - Actions */}
        <div className="flex items-center gap-2">
          {isEditing ? (
            <>
              {/* Save Button */}
              <button
                onClick={onSave}
                disabled={isSaving || !hasUnsavedChanges}
                className={clsx(
                  'flex items-center gap-2 px-4 py-2 font-medium rounded-xl transition-all',
                  hasUnsavedChanges
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:from-emerald-700 hover:to-teal-700 shadow-lg shadow-emerald-500/25'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                )}
              >
                {isSaving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span className="hidden sm:inline">Saving...</span>
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    <span className="hidden sm:inline">Save</span>
                  </>
                )}
              </button>

              {/* Divider */}
              <div className="w-px h-8 bg-gray-200 mx-1" />

              {/* Preview Button */}
              <button
                onClick={onToggleEdit}
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <Eye className="w-4 h-4" />
                <span className="hidden sm:inline">Preview</span>
              </button>
            </>
          ) : (
            <>
              {/* Edit Button */}
              <button
                onClick={onToggleEdit}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-medium rounded-xl hover:from-emerald-700 hover:to-teal-700 transition-all shadow-lg shadow-emerald-500/25"
              >
                <Edit3 className="w-4 h-4" />
                <span className="hidden sm:inline">Edit Dashboard</span>
              </button>
            </>
          )}

          {/* Fullscreen Toggle */}
          <button
            onClick={onToggleFullscreen}
            className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors"
            title={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          >
            {isFullscreen ? (
              <X className="w-5 h-5 text-gray-500" />
            ) : (
              <Maximize2 className="w-5 h-5 text-gray-500" />
            )}
          </button>

          {/* Share Button */}
          <button
            onClick={handleShare}
            className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors"
            title="Share dashboard"
          >
            <Share2 className="w-5 h-5 text-gray-500" />
          </button>

          {/* Settings Dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setShowDropdown(!showDropdown)}
              className={clsx(
                'p-2.5 rounded-xl transition-colors',
                showDropdown ? 'bg-gray-100' : 'hover:bg-gray-100'
              )}
            >
              <MoreHorizontal className="w-5 h-5 text-gray-500" />
            </button>

            {showDropdown && (
              <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-200 py-1 z-50">
                {onDuplicate && (
                  <button
                    onClick={() => {
                      onDuplicate()
                      setShowDropdown(false)
                    }}
                    className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                  >
                    <Copy className="w-4 h-4 text-gray-400" />
                    Duplicate
                  </button>
                )}
                <button
                  onClick={() => {
                    setIsEditingTitle(true)
                    setShowDropdown(false)
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3"
                >
                  <Pencil className="w-4 h-4 text-gray-400" />
                  Rename
                </button>
                {onDelete && (
                  <>
                    <div className="my-1 border-t border-gray-100" />
                    <button
                      onClick={() => {
                        onDelete()
                        setShowDropdown(false)
                      }}
                      className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-3"
                    >
                      <Trash2 className="w-4 h-4" />
                      Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
