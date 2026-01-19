import { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { domToPng } from 'modern-screenshot'
import { jsPDF } from 'jspdf'
// Note: react-window removed - limiting results to 100 items makes virtualization unnecessary
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  useDroppable,
} from '@dnd-kit/core'
import {
  Save,
  ArrowLeft,
  Type,
  FileText as FileIcon,
  X,
  Download,
  ZoomIn,
  ZoomOut,
  Database,
  Send,
  Loader2,
  ChevronDown,
  ChevronRight,
  Search,
  Hash,
  Calendar,
  ToggleLeft,
  Columns,
  PanelRightOpen,
  PanelRightClose,
  Palette,
  FileType,
  Move,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Table2,
  Undo2,
  Redo2,
  ListOrdered,
  List,
  Plus,
  FileDown,
  Image as ImageIcon,
  Upload,
  Trash2,
  Layout,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import { metabaseService } from '../services/metabaseService'
import type {
  LetterPlaceholder,
  MetabaseDatabase,
  MetabaseTable,
} from '../types'

interface TableColumn {
  name: string
  display_name: string
  base_type?: string
  table_name?: string
}

// Letterhead background image settings
interface LetterheadSettings {
  backgroundImage: string | null // base64 or URL - full page background
  enabled: boolean
  opacity: number // 0-100, allows content to be visible over the background
}

// Page size options in pixels (at 96 DPI)
const PAGE_SIZES = {
  A4: { width: 794, height: 1123, label: 'A4' },
  Letter: { width: 816, height: 1056, label: 'Letter' },
  Legal: { width: 816, height: 1344, label: 'Legal' },
}

// Font options
const FONT_FAMILIES = [
  { value: 'Arial, sans-serif', label: 'Arial' },
  { value: 'Times New Roman, serif', label: 'Times New Roman' },
  { value: 'Georgia, serif', label: 'Georgia' },
  { value: 'Verdana, sans-serif', label: 'Verdana' },
  { value: 'Courier New, monospace', label: 'Courier New' },
  { value: 'Trebuchet MS, sans-serif', label: 'Trebuchet MS' },
  { value: 'Garamond, serif', label: 'Garamond' },
]

const FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 48, 72]

// Column type icons
const getColumnTypeIcon = (baseType?: string) => {
  if (!baseType) return Hash
  const type = baseType.toLowerCase()
  if (type.includes('int') || type.includes('float') || type.includes('decimal') || type.includes('number')) return Hash
  if (type.includes('date') || type.includes('time')) return Calendar
  if (type.includes('bool')) return ToggleLeft
  return Type
}

export default function LetterBuilder() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const isNewTemplate = !id || id === 'new'
  const templateId = isNewTemplate ? undefined : parseInt(id, 10)

  // Template state
  const [templateName, setTemplateName] = useState('Untitled Letter')
  const [templateDescription, setTemplateDescription] = useState('')
  const [placeholders, setPlaceholders] = useState<LetterPlaceholder[]>([])

  // Editor ref - content managed directly in DOM to avoid cursor reset issues
  const editorRef = useRef<HTMLDivElement>(null)
  const initialContentLoadedRef = useRef(false)

  // Data source state
  const [databaseId, setDatabaseId] = useState<number | null>(null)
  const [tableColumns, setTableColumns] = useState<TableColumn[]>([])
  const [columnSearch, setColumnSearch] = useState('')

  // Page settings
  const [pageSize, setPageSize] = useState<'A4' | 'Letter' | 'Legal'>('A4')
  const [pageOrientation, setPageOrientation] = useState<'portrait' | 'landscape'>('portrait')
  const [pageMargins, setPageMargins] = useState({ top: 72, right: 72, bottom: 72, left: 72 })

  // Letterhead background settings
  const [letterhead, setLetterhead] = useState<LetterheadSettings>({
    backgroundImage: null,
    enabled: false,
    opacity: 100,
  })
  const letterheadInputRef = useRef<HTMLInputElement>(null)

  // Text formatting state (current selection)
  const [currentFormat, setCurrentFormat] = useState({
    fontFamily: 'Arial, sans-serif',
    fontSize: 14,
    bold: false,
    italic: false,
    underline: false,
    strikethrough: false,
    textAlign: 'left' as 'left' | 'center' | 'right' | 'justify',
    textColor: '#000000',
    bgColor: 'transparent',
  })

  // Default editor font size
  const [editorFontSize, setEditorFontSize] = useState(14)

  // UI state
  const [isEditing] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [zoom, setZoom] = useState(100)

  // Side panel state
  const [showSidePanel, setShowSidePanel] = useState(true)
  const [activePanelTab, setActivePanelTab] = useState<'data' | 'layout' | 'page'>('data')
  const [expandedSections, setExpandedSections] = useState({
    database: true,
    columns: true,
    placeholders: true,
    pageSize: true,
    margins: true,
    letterhead: true,
  })

  // Placeholder dropdown
  const [showPlaceholderDropdown, setShowPlaceholderDropdown] = useState(false)
  const [placeholderDropdownPosition, setPlaceholderDropdownPosition] = useState({ x: 0, y: 0 })
  const [placeholderSearchInDropdown, setPlaceholderSearchInDropdown] = useState('')
  const savedSelectionRef = useRef<Range | null>(null)

  // Drag state for columns
  const [draggedColumn, setDraggedColumn] = useState<TableColumn | null>(null)

  const documentRef = useRef<HTMLDivElement>(null)

  // DnD sensors
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 5,
      },
    })
  )

  // Fetch existing template
  const { data: template, isLoading } = useQuery({
    queryKey: ['letter-template', templateId],
    queryFn: () => letterService.getTemplate(templateId!),
    enabled: !!templateId,
  })

  // Fetch databases
  const { data: databases = [] } = useQuery({
    queryKey: ['metabase-databases'],
    queryFn: () => metabaseService.listDatabases(),
  })

  // Fetch database metadata when database is selected
  const { data: databaseMetadata } = useQuery({
    queryKey: ['metabase-database-metadata', databaseId],
    queryFn: () => metabaseService.getDatabaseMetadata(databaseId!),
    enabled: !!databaseId,
  })

  // Load template data
  useEffect(() => {
    if (template) {
      setTemplateName(template.name)
      setTemplateDescription(template.description || '')
      setPlaceholders(template.placeholders || [])
      setDatabaseId(template.database_id)

      if (template.page_settings) {
        setPageSize(template.page_settings.size as 'A4' | 'Letter' | 'Legal' || 'A4')
        setPageOrientation(template.page_settings.orientation as 'portrait' | 'landscape' || 'portrait')
        if (template.page_settings.margins) {
          setPageMargins(template.page_settings.margins)
        }
      }

      // Load content directly into the editor DOM (not via state to avoid cursor reset)
      if (template.content && editorRef.current) {
        editorRef.current.innerHTML = template.content
        initialContentLoadedRef.current = true
      }

      // Load style settings
      if (template.style) {
        if (template.style.fontSize) {
          setEditorFontSize(template.style.fontSize)
          setCurrentFormat(prev => ({ ...prev, fontSize: template.style.fontSize || 14 }))
        }
        if (template.style.fontFamily) {
          setCurrentFormat(prev => ({ ...prev, fontFamily: template.style.fontFamily || 'Arial, sans-serif' }))
        }
      }

      // Load letterhead settings
      if (template.header_footer) {
        // Support both old format (headerImage) and new format (backgroundImage)
        const bgImage = template.header_footer.backgroundImage || template.header_footer.headerImage || null
        setLetterhead({
          backgroundImage: bgImage,
          enabled: template.header_footer.enabled ?? (template.header_footer.headerEnabled || false),
          opacity: template.header_footer.opacity ?? 100,
        })
      }
    }
  }, [template])

  // Store raw database metadata for lazy column loading
  // We don't load all columns into state upfront to avoid performance issues with large databases
  const totalColumnCount = useMemo(() => {
    if (!databaseMetadata?.tables) return 0
    return databaseMetadata.tables.reduce((count: number, table: MetabaseTable) =>
      count + (table.fields?.length || 0), 0)
  }, [databaseMetadata])

  const totalTableCount = useMemo(() => {
    return databaseMetadata?.tables?.length || 0
  }, [databaseMetadata])

  // Lazy load columns only when user searches (for large databases)
  // This prevents loading 11,000+ columns into memory/DOM upfront
  const LARGE_DATABASE_THRESHOLD = 500 // If more than 500 columns, require search
  const MAX_DISPLAY_COLUMNS = 100 // Maximum columns to display at once

  // Update table columns when database changes - lazy load for large databases
  useEffect(() => {
    if (databaseMetadata && databaseMetadata.tables) {
      const allColumns: TableColumn[] = []
      databaseMetadata.tables.forEach((table: MetabaseTable) => {
        if (table.fields) {
          table.fields.forEach((f: any) => {
            allColumns.push({
              name: f.name,
              display_name: f.display_name || f.name,
              base_type: f.base_type,
              table_name: table.display_name || table.name,
            })
          })
        }
      })

      // For large databases, don't set all columns - only set when user searches
      if (allColumns.length <= LARGE_DATABASE_THRESHOLD) {
        setTableColumns(allColumns)
      } else {
        // Store columns but don't render them all
        setTableColumns(allColumns)
      }
    } else {
      setTableColumns([])
    }
  }, [databaseMetadata])

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: any) => letterService.createTemplate(data),
    onSuccess: (newTemplate) => {
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      navigate(`/letters/${newTemplate.id}`, { replace: true })
      setHasUnsavedChanges(false)
    },
  })

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (data: any) => letterService.updateTemplate(templateId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['letter-template', templateId] })
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      setHasUnsavedChanges(false)
    },
  })

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const content = editorRef.current?.innerHTML || ''

      const data = {
        name: templateName,
        description: templateDescription || undefined,
        content: content,
        blocks: [],
        style: {
          fontSize: editorFontSize,
          fontFamily: 'Arial, sans-serif',
        },
        database_id: databaseId,
        table_id: null,
        table_name: null,
        placeholders,
        page_settings: {
          size: pageSize,
          orientation: pageOrientation,
          margins: pageMargins,
        },
        header_footer: {
          backgroundImage: letterhead.backgroundImage,
          enabled: letterhead.enabled,
          opacity: letterhead.opacity,
        },
      }

      if (isNewTemplate) {
        await createMutation.mutateAsync(data)
      } else {
        await updateMutation.mutateAsync(data)
      }
    } catch (error) {
      console.error('Failed to save template:', error)
    } finally {
      setIsSaving(false)
    }
  }

  // Execute formatting command
  const execCommand = (command: string, value?: string) => {
    document.execCommand(command, false, value)
    editorRef.current?.focus()
    updateCurrentFormat()
    setHasUnsavedChanges(true)
  }

  // Apply font size using span wrapper (execCommand fontSize uses 1-7 scale, not pixels)
  const applyFontSize = (size: number) => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)
    if (range.collapsed) {
      // No selection - just update the default size for new text
      setEditorFontSize(size)
      setCurrentFormat(prev => ({ ...prev, fontSize: size }))
      setHasUnsavedChanges(true)
      return
    }

    // Wrap selected text in a span with font-size
    const span = document.createElement('span')
    span.style.fontSize = `${size}px`

    try {
      range.surroundContents(span)
    } catch (e) {
      // If surroundContents fails (partial selection), use insertHTML
      const selectedText = range.extractContents()
      span.appendChild(selectedText)
      range.insertNode(span)
    }

    // Restore selection
    selection.removeAllRanges()
    const newRange = document.createRange()
    newRange.selectNodeContents(span)
    selection.addRange(newRange)

    setCurrentFormat(prev => ({ ...prev, fontSize: size }))
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  // Get computed font size from selection
  const getSelectionFontSize = (): number => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return editorFontSize

    const range = selection.getRangeAt(0)
    let node: Node | null = range.startContainer

    // Find the element node
    while (node && node.nodeType !== Node.ELEMENT_NODE) {
      node = node.parentNode
    }

    if (node && node instanceof HTMLElement) {
      const computedStyle = window.getComputedStyle(node)
      const fontSize = parseFloat(computedStyle.fontSize)
      return Math.round(fontSize)
    }

    return editorFontSize
  }

  // Debounce ref for format updates
  const formatUpdateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Update current format state based on selection - debounced
  const updateCurrentFormat = useCallback(() => {
    // Clear any pending update
    if (formatUpdateTimeoutRef.current) {
      clearTimeout(formatUpdateTimeoutRef.current)
    }

    // Debounce format detection to avoid running on every event
    formatUpdateTimeoutRef.current = setTimeout(() => {
      const fontSize = getSelectionFontSize()
      setCurrentFormat({
        fontFamily: document.queryCommandValue('fontName') || 'Arial, sans-serif',
        fontSize: fontSize,
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strikethrough: document.queryCommandState('strikeThrough'),
        textAlign: (document.queryCommandValue('justifyLeft') ? 'left' :
          document.queryCommandValue('justifyCenter') ? 'center' :
            document.queryCommandValue('justifyRight') ? 'right' : 'left') as any,
        textColor: document.queryCommandValue('foreColor') || '#000000',
        bgColor: document.queryCommandValue('hiliteColor') || 'transparent',
      })
    }, 50)
  }, [editorFontSize])

  // Debounce ref for placeholder detection
  const placeholderDetectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Handle editor input - optimized to not run expensive operations on every keystroke
  const handleEditorInput = useCallback(() => {
    setHasUnsavedChanges(true)

    // Debounce placeholder detection - only run after 500ms of no typing
    if (placeholderDetectTimeoutRef.current) {
      clearTimeout(placeholderDetectTimeoutRef.current)
    }
    placeholderDetectTimeoutRef.current = setTimeout(() => {
      const content = editorRef.current?.innerText || ''
      detectPlaceholders(content)
    }, 500)
  }, [])

  // Detect placeholders in content - optimized
  const detectPlaceholders = useCallback((content: string) => {
    const regex = /@\{([^}]+)\}/g
    const matches = [...content.matchAll(regex)]
    const detected = matches.map((m) => m[1])

    // Only update if there are new placeholders
    const newPlaceholders: typeof placeholders = []
    detected.forEach((name) => {
      if (!placeholders.find((p) => p.name === name)) {
        const isColumn = tableColumns.some((c) => c.name === name)
        newPlaceholders.push({
          name,
          type: isColumn ? 'database' : 'manual',
          column: isColumn ? name : undefined,
          scope: isColumn ? undefined : 'global',
        })
      }
    })

    // Batch update - only one state update instead of multiple
    if (newPlaceholders.length > 0) {
      setPlaceholders((prev) => [...prev, ...newPlaceholders])
    }
  }, [placeholders, tableColumns])

  // Handle @ key for placeholder insertion
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === '@' && tableColumns.length > 0) {
      e.preventDefault()
      const selection = window.getSelection()
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0)
        // Save the current selection before opening dropdown
        savedSelectionRef.current = range.cloneRange()
        const rect = range.getBoundingClientRect()
        setPlaceholderDropdownPosition({
          x: rect.left || 100,
          y: rect.bottom + 5 || 200,
        })
        setShowPlaceholderDropdown(true)
        setPlaceholderSearchInDropdown('')
      }
    }
    if (e.key === 'Escape') {
      setShowPlaceholderDropdown(false)
    }
  }, [tableColumns])

  // Insert placeholder at cursor or at end of document
  const insertPlaceholderInternal = useCallback((columnName: string, fromSidePanel = false) => {
    const editor = editorRef.current
    if (!editor) return

    // Create professional-looking placeholder element
    const displayName = columnName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())

    // Create the placeholder span element
    const placeholderSpan = document.createElement('span')
    placeholderSpan.className = 'placeholder-tag'
    placeholderSpan.contentEditable = 'false'
    placeholderSpan.dataset.placeholder = columnName
    placeholderSpan.style.cssText = 'font-weight: 600; color: inherit; font-family: inherit; font-size: inherit; cursor: default; user-select: none;'
    placeholderSpan.textContent = `[${displayName}]`

    // Create a text node with a regular space for cursor positioning after
    const spaceAfter = document.createTextNode('\u00A0') // non-breaking space

    // Focus the editor first
    editor.focus()

    const selection = window.getSelection()
    if (!selection) return

    let range: Range

    // Determine where to insert
    if (savedSelectionRef.current) {
      // Restore saved selection (from @ key or toolbar button)
      selection.removeAllRanges()
      selection.addRange(savedSelectionRef.current)
      range = savedSelectionRef.current
      savedSelectionRef.current = null
    } else if (fromSidePanel || selection.rangeCount === 0) {
      // From side panel or no selection - insert at end
      range = document.createRange()
      range.selectNodeContents(editor)
      range.collapse(false)
      selection.removeAllRanges()
      selection.addRange(range)
    } else {
      range = selection.getRangeAt(0)
    }

    // Delete any selected content first
    if (!range.collapsed) {
      range.deleteContents()
    }

    // Insert the placeholder and space using DOM manipulation
    range.insertNode(spaceAfter)
    range.insertNode(placeholderSpan)

    // Position cursor after the space
    const newRange = document.createRange()
    newRange.setStartAfter(spaceAfter)
    newRange.collapse(true)
    selection.removeAllRanges()
    selection.addRange(newRange)

    editor.focus()

    setShowPlaceholderDropdown(false)
    setHasUnsavedChanges(true)

    // Add to placeholders if not exists
    if (!placeholders.find((p) => p.name === columnName)) {
      const isColumn = tableColumns.some((c) => c.name === columnName)
      setPlaceholders((prev) => [
        ...prev,
        {
          name: columnName,
          type: isColumn ? 'database' : 'manual',
          column: isColumn ? columnName : undefined,
          scope: isColumn ? undefined : 'global',
        },
      ])
    }
  }, [placeholders, tableColumns])

  // Stable callback for inserting from side panel - avoids re-creating functions on each render
  const handleInsertFromSidePanel = useCallback((columnName: string) => {
    insertPlaceholderInternal(columnName, true)
  }, [insertPlaceholderInternal])

  // Handle drag start
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event
    if (active.data.current?.type === 'column') {
      setDraggedColumn(active.data.current.column)
    }
  }

  // Handle drag end - drop column into editor
  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggedColumn(null)

    if (active.data.current?.type === 'column' && over?.id === 'document-editor') {
      const column = active.data.current.column as TableColumn
      // Dropped from drag - treat like side panel insert
      insertPlaceholderInternal(column.name, true)
    }
  }

  // Toggle section expansion
  const toggleSection = (section: keyof typeof expandedSections) => {
    setExpandedSections(prev => ({ ...prev, [section]: !prev[section] }))
  }

  // Update placeholder
  const updatePlaceholder = (name: string, updates: Partial<LetterPlaceholder>) => {
    setPlaceholders(
      placeholders.map((p) => (p.name === name ? { ...p, ...updates } : p))
    )
    setHasUnsavedChanges(true)
  }

  // Remove placeholder
  const removePlaceholder = (name: string) => {
    setPlaceholders(placeholders.filter((p) => p.name !== name))
    setHasUnsavedChanges(true)
  }

  // Handle letterhead background image upload
  const handleLetterheadUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file')
      return
    }

    // Validate file size (max 10MB for full-page background)
    if (file.size > 10 * 1024 * 1024) {
      alert('Image size should be less than 10MB')
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result as string
      setLetterhead(prev => ({
        ...prev,
        backgroundImage: base64,
        enabled: true,
      }))
      setHasUnsavedChanges(true)
    }
    reader.readAsDataURL(file)

    // Reset input
    if (letterheadInputRef.current) {
      letterheadInputRef.current.value = ''
    }
  }

  // Remove letterhead background image
  const removeLetterhead = () => {
    setLetterhead(prev => ({
      ...prev,
      backgroundImage: null,
      enabled: false,
    }))
    setHasUnsavedChanges(true)
  }

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 's' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        if (hasUnsavedChanges) {
          handleSave()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [hasUnsavedChanges])

  // Cleanup timeouts on unmount
  useEffect(() => {
    return () => {
      if (placeholderDetectTimeoutRef.current) {
        clearTimeout(placeholderDetectTimeoutRef.current)
      }
      if (formatUpdateTimeoutRef.current) {
        clearTimeout(formatUpdateTimeoutRef.current)
      }
    }
  }, [])

  // Calculate page dimensions
  const getPageDimensions = () => {
    const size = PAGE_SIZES[pageSize]
    if (pageOrientation === 'landscape') {
      return { width: size.height, height: size.width }
    }
    return { width: size.width, height: size.height }
  }

  const pageDimensions = getPageDimensions()

  // Check if this is a large database
  const isLargeDatabase = totalColumnCount > LARGE_DATABASE_THRESHOLD

  // Filter columns by search - memoized to avoid recalculation on every render
  // For large databases, only filter when there's a search term (at least 2 chars)
  const filteredColumns = useMemo(() => {
    // For large databases, require search input before showing results
    if (isLargeDatabase && columnSearch.length < 2) {
      return []
    }

    const searchLower = columnSearch.toLowerCase()
    const filtered = columnSearch
      ? tableColumns.filter(col =>
          col.display_name.toLowerCase().includes(searchLower) ||
          col.name.toLowerCase().includes(searchLower) ||
          (col.table_name && col.table_name.toLowerCase().includes(searchLower))
        )
      : tableColumns

    // Limit results to prevent rendering too many items
    return filtered.slice(0, MAX_DISPLAY_COLUMNS)
  }, [tableColumns, columnSearch, isLargeDatabase])

  // Track if there are more results than displayed
  const hasMoreResults = useMemo(() => {
    if (isLargeDatabase && columnSearch.length < 2) return false
    const searchLower = columnSearch.toLowerCase()
    const totalMatches = columnSearch
      ? tableColumns.filter(col =>
          col.display_name.toLowerCase().includes(searchLower) ||
          col.name.toLowerCase().includes(searchLower) ||
          (col.table_name && col.table_name.toLowerCase().includes(searchLower))
        ).length
      : tableColumns.length
    return totalMatches > MAX_DISPLAY_COLUMNS
  }, [tableColumns, columnSearch, isLargeDatabase])

  // Group columns by table - memoized
  const groupedColumns = useMemo(() => {
    return filteredColumns.reduce((acc, col) => {
      const tableName = col.table_name || 'Unknown'
      if (!acc[tableName]) acc[tableName] = []
      acc[tableName].push(col)
      return acc
    }, {} as Record<string, TableColumn[]>)
  }, [filteredColumns])

  if (!isNewTemplate && isLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <Loader2 className="w-12 h-12 text-purple-600 animate-spin" />
        <p className="text-gray-500 text-sm mt-4">Loading letter template...</p>
      </div>
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
    >
      <div className="h-screen -m-4 lg:-m-6 flex flex-col bg-gray-100">
        {/* Top Menu Bar - Google Docs Style */}
        <div className="flex-shrink-0 bg-white border-b border-gray-200 z-30">
          {/* Title Row */}
          <div className="flex items-center h-12 px-4 border-b border-gray-100">
            <button
              onClick={() => navigate('/letters')}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors mr-2"
            >
              <ArrowLeft className="w-5 h-5 text-gray-500" />
            </button>

            <div className="p-1.5 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-lg mr-3">
              <FileIcon className="w-5 h-5 text-white" />
            </div>

            <div className="flex flex-col">
              {isEditingTitle ? (
                <input
                  type="text"
                  value={templateName}
                  onChange={(e) => {
                    setTemplateName(e.target.value)
                    setHasUnsavedChanges(true)
                  }}
                  onBlur={() => setIsEditingTitle(false)}
                  onKeyDown={(e) => e.key === 'Enter' && setIsEditingTitle(false)}
                  className="text-lg font-medium text-gray-900 bg-white border border-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 px-2 py-0.5 rounded"
                  autoFocus
                />
              ) : (
                <button
                  onClick={() => setIsEditingTitle(true)}
                  className="text-lg font-medium text-gray-900 hover:bg-gray-100 px-2 py-0.5 rounded transition-colors text-left"
                >
                  {templateName || 'Untitled Letter'}
                </button>
              )}
            </div>

            {hasUnsavedChanges && (
              <span className="ml-3 flex items-center gap-1 px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-medium rounded">
                <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                Unsaved
              </span>
            )}

            <div className="flex-1" />

            {/* Right Actions */}
            <div className="flex items-center gap-1">
              {!isNewTemplate && (
                <button
                  onClick={() => navigate(`/letters/${templateId}/generate`)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors"
                >
                  <Send className="w-4 h-4" />
                  Generate
                </button>
              )}

              <button
                onClick={() => setShowShareModal(true)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                title="Export"
              >
                <FileDown className="w-5 h-5 text-gray-500" />
              </button>

              <button
                onClick={handleSave}
                disabled={isSaving || !hasUnsavedChanges}
                className={clsx(
                  'flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium rounded-lg transition-all ml-2',
                  hasUnsavedChanges
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                )}
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save
              </button>

              <button
                onClick={() => setShowSidePanel(!showSidePanel)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors ml-2"
                title={showSidePanel ? 'Hide Panel' : 'Show Panel'}
              >
                {showSidePanel ? <PanelRightClose className="w-5 h-5 text-gray-500" /> : <PanelRightOpen className="w-5 h-5 text-gray-500" />}
              </button>
            </div>
          </div>

          {/* Toolbar Row */}
          <div className="flex items-center h-10 px-2 gap-1 overflow-x-auto">
            {/* Undo/Redo */}
            <button
              onClick={() => execCommand('undo')}
              className="p-1.5 hover:bg-gray-100 rounded transition-colors"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-4 h-4 text-gray-600" />
            </button>
            <button
              onClick={() => execCommand('redo')}
              className="p-1.5 hover:bg-gray-100 rounded transition-colors"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-4 h-4 text-gray-600" />
            </button>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Zoom */}
            <div className="flex items-center gap-1 px-2">
              <button
                onClick={() => setZoom(Math.max(50, zoom - 10))}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <ZoomOut className="w-4 h-4 text-gray-600" />
              </button>
              <span className="text-xs text-gray-600 w-10 text-center">{zoom}%</span>
              <button
                onClick={() => setZoom(Math.min(200, zoom + 10))}
                className="p-1 hover:bg-gray-100 rounded"
              >
                <ZoomIn className="w-4 h-4 text-gray-600" />
              </button>
            </div>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Font Family */}
            <select
              value={currentFormat.fontFamily}
              onChange={(e) => execCommand('fontName', e.target.value)}
              className="h-7 px-2 text-sm border border-gray-200 rounded hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white min-w-[120px]"
            >
              {FONT_FAMILIES.map((font) => (
                <option key={font.value} value={font.value} style={{ fontFamily: font.value }}>
                  {font.label}
                </option>
              ))}
            </select>

            {/* Font Size */}
            <select
              value={currentFormat.fontSize}
              onChange={(e) => applyFontSize(Number(e.target.value))}
              className="h-7 px-2 text-sm border border-gray-200 rounded hover:border-gray-300 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white w-16"
            >
              {FONT_SIZES.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Text Formatting */}
            <button
              onClick={() => execCommand('bold')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.bold ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Bold (Ctrl+B)"
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('italic')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.italic ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Italic (Ctrl+I)"
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('underline')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.underline ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Underline (Ctrl+U)"
            >
              <Underline className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('strikeThrough')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.strikethrough ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Strikethrough"
            >
              <Strikethrough className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Text Color */}
            <div className="relative">
              <input
                type="color"
                value={currentFormat.textColor}
                onChange={(e) => execCommand('foreColor', e.target.value)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                title="Text color"
              />
              <div className="p-1.5 hover:bg-gray-100 rounded transition-colors cursor-pointer">
                <Type className="w-4 h-4 text-gray-600" />
                <div
                  className="h-0.5 w-full mt-0.5 rounded"
                  style={{ backgroundColor: currentFormat.textColor }}
                />
              </div>
            </div>

            {/* Background Color */}
            <div className="relative">
              <input
                type="color"
                value={currentFormat.bgColor === 'transparent' ? '#ffffff' : currentFormat.bgColor}
                onChange={(e) => execCommand('hiliteColor', e.target.value)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                title="Highlight color"
              />
              <div className="p-1.5 hover:bg-gray-100 rounded transition-colors cursor-pointer">
                <Palette className="w-4 h-4 text-gray-600" />
              </div>
            </div>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Alignment */}
            <button
              onClick={() => execCommand('justifyLeft')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.textAlign === 'left' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Align left"
            >
              <AlignLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('justifyCenter')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.textAlign === 'center' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Align center"
            >
              <AlignCenter className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('justifyRight')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.textAlign === 'right' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Align right"
            >
              <AlignRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('justifyFull')}
              className={clsx(
                'p-1.5 rounded transition-colors',
                currentFormat.textAlign === 'justify' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
              )}
              title="Justify"
            >
              <AlignJustify className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Lists */}
            <button
              onClick={() => execCommand('insertOrderedList')}
              className="p-1.5 hover:bg-gray-100 rounded transition-colors text-gray-600"
              title="Numbered list"
            >
              <ListOrdered className="w-4 h-4" />
            </button>
            <button
              onClick={() => execCommand('insertUnorderedList')}
              className="p-1.5 hover:bg-gray-100 rounded transition-colors text-gray-600"
              title="Bulleted list"
            >
              <List className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-gray-300 mx-1" />

            {/* Insert Placeholder Button */}
            <button
              onMouseDown={(e) => {
                // Prevent the button click from stealing focus
                e.preventDefault()
              }}
              onClick={() => {
                // Save current selection before opening dropdown
                const selection = window.getSelection()
                if (selection && selection.rangeCount > 0) {
                  const range = selection.getRangeAt(0)
                  savedSelectionRef.current = range.cloneRange()
                  const rect = range.getBoundingClientRect()
                  setPlaceholderDropdownPosition({
                    x: rect.left || 400,
                    y: rect.bottom + 5 || 200,
                  })
                } else {
                  // If no selection, position dropdown in center
                  setPlaceholderDropdownPosition({
                    x: window.innerWidth / 2 - 160,
                    y: 200,
                  })
                }
                setShowPlaceholderDropdown(true)
                setPlaceholderSearchInDropdown('')
              }}
              disabled={tableColumns.length === 0}
              className={clsx(
                'flex items-center gap-1 px-2 py-1 text-sm font-medium rounded transition-colors',
                tableColumns.length > 0
                  ? 'text-blue-600 hover:bg-blue-50'
                  : 'text-gray-400 cursor-not-allowed'
              )}
              title="Insert placeholder (type @ in editor)"
            >
              <Database className="w-4 h-4" />
              Insert Field
            </button>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="flex-1 flex overflow-hidden">
          {/* Document Canvas */}
          <div className="flex-1 overflow-auto bg-gray-200 flex justify-center py-8">
            <DroppableEditor id="document-editor">
              <div
                ref={documentRef}
                className="bg-white shadow-lg relative"
                style={{
                  width: `${pageDimensions.width * (zoom / 100)}px`,
                  minHeight: `${pageDimensions.height * (zoom / 100)}px`,
                  transform: `scale(1)`,
                  transformOrigin: 'top center',
                }}
              >
                {/* Letterhead Background Image */}
                {letterhead.enabled && letterhead.backgroundImage && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      opacity: letterhead.opacity / 100,
                    }}
                  >
                    <img
                      src={letterhead.backgroundImage}
                      alt="Letterhead Background"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Page Content */}
                <div
                  ref={editorRef}
                  contentEditable={isEditing}
                  suppressContentEditableWarning
                  onInput={handleEditorInput}
                  onKeyDown={handleKeyDown}
                  onSelect={updateCurrentFormat}
                  className="outline-none leading-relaxed relative z-10"
                  style={{
                    padding: `${pageMargins.top * (zoom / 100)}px ${pageMargins.right * (zoom / 100)}px ${pageMargins.bottom * (zoom / 100)}px ${pageMargins.left * (zoom / 100)}px`,
                    fontFamily: 'Arial, sans-serif',
                    fontSize: `${editorFontSize}px`,
                    lineHeight: 1.75,
                    minHeight: `${pageDimensions.height * (zoom / 100)}px`,
                  }}
                />
              </div>
            </DroppableEditor>
          </div>

          {/* Side Panel */}
          {showSidePanel && (
            <div className="w-72 bg-white border-l border-gray-200 flex flex-col overflow-hidden">
              {/* Panel Tabs */}
              <div className="flex border-b border-gray-200 bg-gray-50">
                {[
                  { id: 'data', label: 'Data', icon: Database },
                  { id: 'layout', label: 'Layout', icon: Layout },
                  { id: 'page', label: 'Page', icon: FileType },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActivePanelTab(tab.id as any)}
                    className={clsx(
                      'flex-1 flex flex-col items-center gap-1 py-2.5 text-xs font-medium transition-all border-b-2',
                      activePanelTab === tab.id
                        ? 'text-blue-600 border-blue-600 bg-white'
                        : 'text-gray-500 border-transparent hover:text-gray-700 hover:bg-gray-100'
                    )}
                  >
                    <tab.icon className="w-4 h-4" />
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Panel Content */}
              <div className="flex-1 overflow-y-auto p-4">
                {/* Data Tab */}
                {activePanelTab === 'data' && (
                  <div className="space-y-4">
                    {/* Database Selection */}
                    <div>
                      <button
                        onClick={() => toggleSection('database')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                      >
                        <span className="flex items-center gap-2">
                          <Database className="w-4 h-4 text-gray-500" />
                          Data Source
                        </span>
                        {expandedSections.database ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      {expandedSections.database && (
                        <div className="space-y-3">
                          <select
                            value={databaseId || ''}
                            onChange={(e) => {
                              const newDbId = e.target.value ? Number(e.target.value) : null
                              setDatabaseId(newDbId)
                              setTableColumns([])
                              setHasUnsavedChanges(true)
                            }}
                            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          >
                            <option value="">Select database...</option>
                            {databases.map((db: MetabaseDatabase) => (
                              <option key={db.id} value={db.id}>{db.name}</option>
                            ))}
                          </select>

                          {databaseId && databaseMetadata && (
                            <div className="text-xs text-gray-500 flex items-center gap-1.5 p-2 bg-green-50 rounded-lg border border-green-200">
                              <div className="w-2 h-2 bg-green-500 rounded-full" />
                              <span>
                                {totalTableCount} tables, {totalColumnCount.toLocaleString()} fields
                              </span>
                            </div>
                          )}
                          {isLargeDatabase && (
                            <div className="text-xs text-amber-700 p-2 bg-amber-50 rounded-lg border border-amber-200">
                              Large database detected. Type to search fields.
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Columns */}
                    {totalColumnCount > 0 && (
                      <div>
                        <button
                          onClick={() => toggleSection('columns')}
                          className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                        >
                          <span className="flex items-center gap-2">
                            <Columns className="w-4 h-4 text-gray-500" />
                            Fields
                            <span className="text-xs font-normal text-gray-400">({totalColumnCount.toLocaleString()})</span>
                          </span>
                          {expandedSections.columns ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>

                        {expandedSections.columns && (
                          <div className="space-y-2">
                            <div className="relative">
                              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={columnSearch}
                                onChange={(e) => setColumnSearch(e.target.value)}
                                placeholder={isLargeDatabase ? "Type to search fields..." : "Search fields..."}
                                className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                              />
                            </div>

                            {/* Large database - show search prompt */}
                            {isLargeDatabase && columnSearch.length < 2 && (
                              <div className="text-center py-6 text-gray-500">
                                <Search className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                                <p className="text-sm">Type at least 2 characters to search</p>
                                <p className="text-xs text-gray-400 mt-1">{totalColumnCount.toLocaleString()} fields available</p>
                              </div>
                            )}

                            {/* Results info */}
                            {filteredColumns.length > 0 && (
                              <div className="text-xs text-gray-500 flex items-center justify-between">
                                <span>Showing {filteredColumns.length} fields{hasMoreResults ? ` (of ${totalColumnCount.toLocaleString()})` : ''}</span>
                                {hasMoreResults && <span className="text-amber-600">Refine search for more</span>}
                              </div>
                            )}

                            {/* Column list - use virtualization for better performance */}
                            {filteredColumns.length > 0 && (
                              <VirtualizedColumnList
                                columns={filteredColumns}
                                groupedColumns={groupedColumns}
                                onInsertColumn={handleInsertFromSidePanel}
                              />
                            )}

                            {/* No results */}
                            {columnSearch.length >= 2 && filteredColumns.length === 0 && (
                              <div className="text-center py-4 text-gray-500">
                                <p className="text-sm">No fields found for "{columnSearch}"</p>
                              </div>
                            )}

                            <p className="text-xs text-gray-400 flex items-center gap-1">
                              <Move className="w-3 h-3" />
                              Click + or type @ in editor to insert
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Placeholders */}
                    {placeholders.length > 0 && (
                      <div>
                        <button
                          onClick={() => toggleSection('placeholders')}
                          className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                        >
                          <span className="flex items-center gap-2">
                            Placeholders Used
                            <span className="text-xs font-normal text-gray-400">({placeholders.length})</span>
                          </span>
                          {expandedSections.placeholders ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </button>

                        {expandedSections.placeholders && (
                          <div className="space-y-2">
                            {placeholders.map((placeholder) => (
                              <div key={placeholder.name} className="p-2 bg-gray-50 rounded-lg">
                                <div className="flex items-center justify-between mb-1">
                                  <code className="text-xs font-medium text-blue-600">@{'{' + placeholder.name + '}'}</code>
                                  <button
                                    onClick={() => removePlaceholder(placeholder.name)}
                                    className="p-0.5 hover:bg-gray-200 rounded"
                                  >
                                    <X className="w-3 h-3 text-gray-400" />
                                  </button>
                                </div>
                                <div className="flex gap-1">
                                  <select
                                    value={placeholder.type}
                                    onChange={(e) => updatePlaceholder(placeholder.name, {
                                      type: e.target.value as 'database' | 'manual',
                                      scope: e.target.value === 'manual' ? 'global' : undefined,
                                    })}
                                    className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded"
                                  >
                                    <option value="database">Database</option>
                                    <option value="manual">Manual</option>
                                  </select>
                                  {placeholder.type === 'manual' && (
                                    <select
                                      value={placeholder.scope || 'global'}
                                      onChange={(e) => updatePlaceholder(placeholder.name, {
                                        scope: e.target.value as 'global' | 'per_employee',
                                      })}
                                      className="flex-1 px-2 py-1 text-xs border border-gray-200 rounded"
                                    >
                                      <option value="global">Global</option>
                                      <option value="per_employee">Per Row</option>
                                    </select>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Layout Tab */}
                {activePanelTab === 'layout' && (
                  <div className="space-y-4">
                    {/* Letterhead Background Section */}
                    <div>
                      <button
                        onClick={() => toggleSection('letterhead')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                      >
                        <span className="flex items-center gap-2">
                          <ImageIcon className="w-4 h-4 text-gray-500" />
                          Letterhead Background
                        </span>
                        {expandedSections.letterhead ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      {expandedSections.letterhead && (
                        <div className="space-y-3">
                          {/* Letterhead Image Preview/Upload */}
                          {letterhead.backgroundImage ? (
                            <div className="relative">
                              <img
                                src={letterhead.backgroundImage}
                                alt="Letterhead"
                                className="w-full h-auto rounded-lg border border-gray-200 object-contain"
                                style={{ maxHeight: '200px' }}
                              />
                              <button
                                onClick={removeLetterhead}
                                className="absolute top-1 right-1 p-1 bg-red-500 text-white rounded-full hover:bg-red-600 transition-colors"
                                title="Remove letterhead"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => letterheadInputRef.current?.click()}
                              className="w-full flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-gray-300 rounded-lg hover:border-blue-400 hover:bg-blue-50/50 transition-colors"
                            >
                              <Upload className="w-8 h-8 text-gray-400" />
                              <span className="text-sm font-medium text-gray-600">Upload Letterhead</span>
                              <span className="text-xs text-gray-400">Full page background image</span>
                              <span className="text-xs text-gray-400">PNG, JPG up to 10MB</span>
                            </button>
                          )}
                          <input
                            ref={letterheadInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLetterheadUpload}
                            className="hidden"
                          />

                          {/* Letterhead Settings */}
                          {letterhead.backgroundImage && (
                            <>
                              <div className="flex items-center justify-between">
                                <label className="text-xs text-gray-600">Enable letterhead</label>
                                <button
                                  onClick={() => {
                                    setLetterhead(prev => ({ ...prev, enabled: !prev.enabled }))
                                    setHasUnsavedChanges(true)
                                  }}
                                  className={clsx(
                                    'relative w-10 h-5 rounded-full transition-colors',
                                    letterhead.enabled ? 'bg-blue-500' : 'bg-gray-300'
                                  )}
                                >
                                  <span
                                    className={clsx(
                                      'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform',
                                      letterhead.enabled ? 'translate-x-5' : 'translate-x-0.5'
                                    )}
                                  />
                                </button>
                              </div>

                              <div>
                                <label className="block text-xs text-gray-600 mb-1">Background opacity (%)</label>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="range"
                                    value={letterhead.opacity}
                                    onChange={(e) => {
                                      setLetterhead(prev => ({ ...prev, opacity: Number(e.target.value) }))
                                      setHasUnsavedChanges(true)
                                    }}
                                    min={10}
                                    max={100}
                                    className="flex-1"
                                  />
                                  <span className="text-xs text-gray-600 w-8 text-right">{letterhead.opacity}%</span>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Info text */}
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <p className="text-xs text-blue-700">
                        Upload your letterhead design as a full-page background image. The image will cover the entire letter and your content will appear on top.
                      </p>
                    </div>
                  </div>
                )}

                {/* Page Tab */}
                {activePanelTab === 'page' && (
                  <div className="space-y-4">
                    {/* Page Size */}
                    <div>
                      <button
                        onClick={() => toggleSection('pageSize')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                      >
                        <span>Page Size</span>
                        {expandedSections.pageSize ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      {expandedSections.pageSize && (
                        <div className="space-y-3">
                          <div className="space-y-1">
                            {Object.entries(PAGE_SIZES).map(([key, value]) => (
                              <label
                                key={key}
                                className={clsx(
                                  'flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition-all',
                                  pageSize === key
                                    ? 'border-blue-500 bg-blue-50'
                                    : 'border-gray-200 hover:border-gray-300'
                                )}
                              >
                                <input
                                  type="radio"
                                  name="pageSize"
                                  value={key}
                                  checked={pageSize === key}
                                  onChange={() => {
                                    setPageSize(key as 'A4' | 'Letter' | 'Legal')
                                    setHasUnsavedChanges(true)
                                  }}
                                  className="w-4 h-4 text-blue-600"
                                />
                                <span className="text-sm text-gray-700">{value.label}</span>
                              </label>
                            ))}
                          </div>

                          <div>
                            <label className="block text-xs font-medium text-gray-600 mb-2">Orientation</label>
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  setPageOrientation('portrait')
                                  setHasUnsavedChanges(true)
                                }}
                                className={clsx(
                                  'flex-1 flex items-center justify-center gap-2 py-2 text-sm border rounded-lg transition-all',
                                  pageOrientation === 'portrait'
                                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                                )}
                              >
                                <div className="w-3 h-4 border-2 border-current rounded-sm" />
                                Portrait
                              </button>
                              <button
                                onClick={() => {
                                  setPageOrientation('landscape')
                                  setHasUnsavedChanges(true)
                                }}
                                className={clsx(
                                  'flex-1 flex items-center justify-center gap-2 py-2 text-sm border rounded-lg transition-all',
                                  pageOrientation === 'landscape'
                                    ? 'border-blue-500 bg-blue-50 text-blue-700'
                                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                                )}
                              >
                                <div className="w-4 h-3 border-2 border-current rounded-sm" />
                                Landscape
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Margins */}
                    <div>
                      <button
                        onClick={() => toggleSection('margins')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-2"
                      >
                        <span>Margins (px)</span>
                        {expandedSections.margins ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>

                      {expandedSections.margins && (
                        <div className="grid grid-cols-2 gap-2">
                          {['top', 'right', 'bottom', 'left'].map((side) => (
                            <div key={side}>
                              <label className="block text-xs text-gray-500 mb-1 capitalize">{side}</label>
                              <input
                                type="number"
                                value={pageMargins[side as keyof typeof pageMargins]}
                                onChange={(e) => {
                                  setPageMargins({ ...pageMargins, [side]: Number(e.target.value) })
                                  setHasUnsavedChanges(true)
                                }}
                                className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded-lg"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Zoom */}
                    <div>
                      <label className="block text-sm font-semibold text-gray-900 mb-2">Zoom</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="range"
                          min="50"
                          max="200"
                          value={zoom}
                          onChange={(e) => setZoom(Number(e.target.value))}
                          className="flex-1"
                        />
                        <span className="text-sm text-gray-600 w-12 text-right">{zoom}%</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Placeholder Dropdown */}
        {showPlaceholderDropdown && tableColumns.length > 0 && (
          <PlaceholderDropdown
            columns={tableColumns}
            position={placeholderDropdownPosition}
            search={placeholderSearchInDropdown}
            onSearchChange={setPlaceholderSearchInDropdown}
            onSelect={insertPlaceholderInternal}
            onClose={() => setShowPlaceholderDropdown(false)}
          />
        )}

        {/* Export Modal */}
        {showShareModal && (
          <ExportModal
            templateName={templateName}
            documentRef={documentRef}
            onClose={() => setShowShareModal(false)}
          />
        )}

        {/* Drag Overlay */}
        <DragOverlay>
          {draggedColumn && (
            <div className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg shadow-lg">
              <Database className="w-4 h-4" />
              <span className="text-sm font-medium">@{'{' + draggedColumn.name + '}'}</span>
            </div>
          )}
        </DragOverlay>
      </div>
    </DndContext>
  )
}

// Droppable Editor Wrapper
function DroppableEditor({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id })

  return (
    <div
      ref={setNodeRef}
      className={clsx(
        'transition-all',
        isOver && 'ring-4 ring-blue-400 ring-opacity-50'
      )}
    >
      {children}
    </div>
  )
}

// Optimized Column List - for large databases with search-first approach
// Since we limit results to 100 items, virtualization is not necessary
const VirtualizedColumnList = memo(function VirtualizedColumnList({
  columns,
  groupedColumns,
  onInsertColumn,
}: {
  columns: TableColumn[]
  groupedColumns: Record<string, TableColumn[]>
  onInsertColumn: (name: string) => void
}) {
  if (columns.length === 0) {
    return null
  }

  return (
    <div className="space-y-2 max-h-64 overflow-y-auto">
      {Object.entries(groupedColumns).map(([tableName, cols]) => (
        <div key={tableName}>
          <div className="flex items-center gap-1.5 mb-1 sticky top-0 bg-white py-1 z-10">
            <Table2 className="w-3 h-3 text-gray-400" />
            <span className="text-xs font-medium text-gray-500 uppercase tracking-wide truncate">{tableName}</span>
          </div>
          <div className="space-y-1">
            {cols.map((col) => {
              const TypeIcon = getColumnTypeIcon(col.base_type)
              return (
                <div
                  key={`${tableName}-${col.name}`}
                  className="flex items-center gap-1.5 px-2 py-1.5 bg-white border border-gray-200 rounded-lg hover:border-blue-300 hover:bg-blue-50/50 transition-all group"
                >
                  <TypeIcon className="w-3 h-3 text-gray-400" />
                  <span className="text-xs text-gray-700 truncate flex-1" title={`${col.table_name}.${col.name}`}>
                    {col.display_name}
                  </span>
                  <button
                    onClick={() => onInsertColumn(col.name)}
                    className="p-0.5 opacity-0 group-hover:opacity-100 hover:bg-blue-100 rounded transition-all"
                    title="Insert field"
                  >
                    <Plus className="w-3 h-3 text-blue-600" />
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
})

// Placeholder Dropdown - memoized with support for large databases
const PlaceholderDropdown = memo(function PlaceholderDropdown({
  columns,
  position,
  search,
  onSearchChange,
  onSelect,
  onClose,
}: {
  columns: TableColumn[]
  position: { x: number; y: number }
  search: string
  onSearchChange: (value: string) => void
  onSelect: (columnName: string) => void
  onClose: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isLargeDataset = columns.length > 500
  const MAX_DROPDOWN_RESULTS = 50

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  // Memoize filtered and grouped columns with limit for large datasets
  const { filtered, groupedColumns, hasMore } = useMemo(() => {
    // For large datasets, require search
    if (isLargeDataset && search.length < 2) {
      return { filtered: [], groupedColumns: {}, hasMore: false }
    }

    const searchLower = search.toLowerCase()
    const allFiltered = search
      ? columns.filter(c =>
          c.display_name.toLowerCase().includes(searchLower) ||
          c.name.toLowerCase().includes(searchLower) ||
          (c.table_name && c.table_name.toLowerCase().includes(searchLower))
        )
      : columns

    // Limit results
    const filteredCols = allFiltered.slice(0, MAX_DROPDOWN_RESULTS)
    const hasMore = allFiltered.length > MAX_DROPDOWN_RESULTS

    const grouped = filteredCols.reduce((acc, col) => {
      const tableName = col.table_name || 'Unknown'
      if (!acc[tableName]) acc[tableName] = []
      acc[tableName].push(col)
      return acc
    }, {} as Record<string, TableColumn[]>)

    return { filtered: filteredCols, groupedColumns: grouped, hasMore }
  }, [columns, search, isLargeDataset])

  // Handle keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
    } else if (e.key === 'Enter' && filtered.length > 0) {
      onSelect(filtered[0].name)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <div
        className="fixed bg-white rounded-xl shadow-2xl border border-gray-200 w-80 z-50 overflow-hidden"
        style={{
          left: Math.min(position.x, window.innerWidth - 340),
          top: Math.min(position.y, window.innerHeight - 400),
        }}
      >
        <div className="p-3 border-b border-gray-100">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isLargeDataset ? "Type to search fields..." : "Search fields..."}
              className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto">
          {/* Large dataset - require search */}
          {isLargeDataset && search.length < 2 ? (
            <div className="text-center py-6 text-gray-500">
              <Search className="w-6 h-6 mx-auto mb-2 text-gray-300" />
              <p className="text-sm">Type at least 2 characters</p>
              <p className="text-xs text-gray-400 mt-1">{columns.length.toLocaleString()} fields available</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-6">No fields found</p>
          ) : (
            <>
              {Object.entries(groupedColumns).map(([tableName, cols]) => (
                <div key={tableName}>
                  <div className="sticky top-0 bg-gray-50 px-3 py-1.5 border-b border-gray-100 flex items-center gap-1.5">
                    <Table2 className="w-3 h-3 text-gray-400" />
                    <span className="text-xs font-medium text-gray-500 uppercase tracking-wide truncate">{tableName}</span>
                  </div>
                  {cols.map((col) => {
                    const TypeIcon = getColumnTypeIcon(col.base_type)
                    return (
                      <button
                        key={`${tableName}-${col.name}`}
                        onClick={() => onSelect(col.name)}
                        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-blue-50 transition-colors text-left"
                      >
                        <TypeIcon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                        <span className="text-sm text-gray-700 truncate flex-1">{col.display_name}</span>
                        <code className="text-xs text-blue-500 font-mono bg-blue-50 px-1.5 py-0.5 rounded flex-shrink-0">
                          @{col.name}
                        </code>
                      </button>
                    )
                  })}
                </div>
              ))}
              {hasMore && (
                <div className="text-xs text-amber-600 text-center py-2 bg-amber-50 border-t border-amber-100">
                  Showing first {MAX_DROPDOWN_RESULTS} results. Refine search for more.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  )
})

// Export Modal
function ExportModal({
  templateName,
  documentRef,
  onClose,
}: {
  templateName: string
  documentRef: React.RefObject<HTMLDivElement | null>
  onClose: () => void
}) {
  const [isExporting, setIsExporting] = useState(false)

  const handlePDFExport = async () => {
    if (!documentRef.current) return

    setIsExporting(true)
    try {
      const dataUrl = await domToPng(documentRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
      })

      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = reject
        img.src = dataUrl
      })

      const imgWidth = 210
      const pageHeight = 297
      const imgHeight = (img.height * imgWidth) / img.width

      const pdf = new jsPDF('p', 'mm', 'a4')
      let heightLeft = imgHeight
      let position = 0

      pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight)
      heightLeft -= pageHeight

      while (heightLeft > 0) {
        position = heightLeft - imgHeight
        pdf.addPage()
        pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight)
        heightLeft -= pageHeight
      }

      pdf.save(`${templateName.replace(/[^a-z0-9]/gi, '_')}.pdf`)
    } catch (error) {
      console.error('Failed to export PDF:', error)
      alert('Failed to export PDF')
    } finally {
      setIsExporting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-5 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-900">Export Document</h2>
            <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg">
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-3">
          <button
            onClick={handlePDFExport}
            disabled={isExporting}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-medium disabled:opacity-50"
          >
            <Download className="w-5 h-5" />
            {isExporting ? 'Exporting...' : 'Download as PDF'}
          </button>
        </div>
      </div>
    </div>
  )
}
