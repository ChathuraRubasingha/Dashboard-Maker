import { useState, useEffect, useRef, useCallback, useMemo, memo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { domToPng } from 'modern-screenshot'
import { jsPDF } from 'jspdf'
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
  Sparkles,
  Check,
  BarChart3,
  Grip,
  Settings2,
  Users,
  Globe,
  Pencil,
  FileQuestion,
  AlignVerticalJustifyStart,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import { metabaseService } from '../services/metabaseService'
import { visualizationService } from '../services/visualizationService'
import type {
  LetterPlaceholder,
  MetabaseDatabase,
  MetabaseTable,
  Visualization,
  LetterDataSourceType,
} from '../types'

interface TableColumn {
  name: string
  display_name: string
  base_type?: string
  table_name?: string
}

// Letterhead background image settings
interface LetterheadSettings {
  backgroundImage: string | null
  enabled: boolean
  opacity: number
  contentTopOffset: number  // Extra pixels to push content down from top margin
}

// Page size options in pixels (at 96 DPI)
const PAGE_SIZES = {
  A4: { width: 794, height: 1123, label: 'A4', desc: '210 × 297 mm' },
  Letter: { width: 816, height: 1056, label: 'Letter', desc: '8.5 × 11 in' },
  Legal: { width: 816, height: 1344, label: 'Legal', desc: '8.5 × 14 in' },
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

  // Editor ref
  const editorRef = useRef<HTMLDivElement>(null)
  const initialContentLoadedRef = useRef(false)

  // Data source state
  const [dataSourceType, setDataSourceType] = useState<LetterDataSourceType>('table')
  const [databaseId, setDatabaseId] = useState<number | null>(null)
  const [visualizationId, setVisualizationId] = useState<number | null>(null)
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
    contentTopOffset: 0,
  })
  const letterheadInputRef = useRef<HTMLInputElement>(null)

  // Text formatting state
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

  const [editorFontSize, setEditorFontSize] = useState(14)

  // UI state
  const [isEditing] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const [showShareModal, setShowShareModal] = useState(false)
  const [isEditingTitle, setIsEditingTitle] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [saveSuccess, setSaveSuccess] = useState(false)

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

  // Drag state
  const [draggedColumn, setDraggedColumn] = useState<TableColumn | null>(null)

  // Manual placeholder modal state
  const [showAddManualModal, setShowAddManualModal] = useState(false)
  const [newManualPlaceholder, setNewManualPlaceholder] = useState({
    name: '',
    scope: 'global' as 'global' | 'per_employee',
    inputType: 'text' as 'text' | 'date' | 'textarea',
  })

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

  // Fetch database metadata
  const { data: databaseMetadata } = useQuery({
    queryKey: ['metabase-database-metadata', databaseId],
    queryFn: () => metabaseService.getDatabaseMetadata(databaseId!),
    enabled: !!databaseId && dataSourceType === 'table',
  })

  // Fetch visualizations
  const { data: visualizations = [] } = useQuery({
    queryKey: ['visualizations'],
    queryFn: () => visualizationService.list(false),
  })

  // Fetch visualization columns
  const { data: visualizationColumnsData, isLoading: isLoadingVizColumns } = useQuery({
    queryKey: ['visualization-columns', visualizationId],
    queryFn: () => letterService.getVisualizationColumns(visualizationId!),
    enabled: !!visualizationId && dataSourceType === 'visualization',
  })

  // Load template data
  useEffect(() => {
    if (template) {
      setTemplateName(template.name)
      setTemplateDescription(template.description || '')
      setPlaceholders(template.placeholders || [])
      setDatabaseId(template.database_id)
      setDataSourceType(template.data_source_type || 'table')
      setVisualizationId(template.visualization_id || null)

      if (template.page_settings) {
        setPageSize(template.page_settings.size as 'A4' | 'Letter' | 'Legal' || 'A4')
        setPageOrientation(template.page_settings.orientation as 'portrait' | 'landscape' || 'portrait')
        if (template.page_settings.margins) {
          setPageMargins(template.page_settings.margins)
        }
      }

      if (template.content && editorRef.current) {
        editorRef.current.innerHTML = template.content
        initialContentLoadedRef.current = true
      }

      if (template.style) {
        if (template.style.fontSize) {
          setEditorFontSize(template.style.fontSize)
          setCurrentFormat(prev => ({ ...prev, fontSize: template.style.fontSize || 14 }))
        }
        if (template.style.fontFamily) {
          setCurrentFormat(prev => ({ ...prev, fontFamily: template.style.fontFamily || 'Arial, sans-serif' }))
        }
      }

      if (template.header_footer) {
        const bgImage = template.header_footer.backgroundImage || template.header_footer.headerImage || null
        setLetterhead({
          backgroundImage: bgImage,
          enabled: template.header_footer.enabled ?? (template.header_footer.headerEnabled || false),
          opacity: template.header_footer.opacity ?? 100,
          contentTopOffset: template.header_footer.contentTopOffset ?? 0,
        })
      }
    }
  }, [template])

  // Database metrics
  const totalColumnCount = useMemo(() => {
    if (!databaseMetadata?.tables) return 0
    return databaseMetadata.tables.reduce((count: number, table: MetabaseTable) =>
      count + (table.fields?.length || 0), 0)
  }, [databaseMetadata])

  const totalTableCount = useMemo(() => {
    return databaseMetadata?.tables?.length || 0
  }, [databaseMetadata])

  const LARGE_DATABASE_THRESHOLD = 500
  const MAX_DISPLAY_COLUMNS = 100

  // Update table columns when database changes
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
      setTableColumns(allColumns)
    } else if (dataSourceType === 'table') {
      setTableColumns([])
    }
  }, [databaseMetadata, dataSourceType])

  // Update columns when visualization columns are loaded
  useEffect(() => {
    if (dataSourceType === 'visualization' && visualizationColumnsData) {
      const vizColumns: TableColumn[] = visualizationColumnsData.columns.map(col => ({
        name: col.name,
        display_name: col.display_name || col.name,
        base_type: col.base_type,
        table_name: visualizationColumnsData.visualization_name,
      }))
      setTableColumns(vizColumns)
    } else if (dataSourceType === 'visualization' && !visualizationId) {
      setTableColumns([])
    }
  }, [visualizationColumnsData, visualizationId, dataSourceType])

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: any) => letterService.createTemplate(data),
    onSuccess: (newTemplate) => {
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      navigate(`/letters/${newTemplate.id}`, { replace: true })
      setHasUnsavedChanges(false)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 2000)
    },
  })

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (data: any) => letterService.updateTemplate(templateId!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['letter-template', templateId] })
      queryClient.invalidateQueries({ queryKey: ['letter-templates'] })
      setHasUnsavedChanges(false)
      setSaveSuccess(true)
      setTimeout(() => setSaveSuccess(false), 2000)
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
        data_source_type: dataSourceType,
        database_id: dataSourceType === 'table' ? databaseId : null,
        table_id: null,
        table_name: null,
        visualization_id: dataSourceType === 'visualization' ? visualizationId : null,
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
          contentTopOffset: letterhead.contentTopOffset,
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

  // Apply font size
  const applyFontSize = (size: number) => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return

    const range = selection.getRangeAt(0)
    if (range.collapsed) {
      setEditorFontSize(size)
      setCurrentFormat(prev => ({ ...prev, fontSize: size }))
      setHasUnsavedChanges(true)
      return
    }

    const span = document.createElement('span')
    span.style.fontSize = `${size}px`

    try {
      range.surroundContents(span)
    } catch {
      const selectedText = range.extractContents()
      span.appendChild(selectedText)
      range.insertNode(span)
    }

    selection.removeAllRanges()
    const newRange = document.createRange()
    newRange.selectNodeContents(span)
    selection.addRange(newRange)

    setCurrentFormat(prev => ({ ...prev, fontSize: size }))
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  // Get computed font size
  const getSelectionFontSize = (): number => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return editorFontSize

    const range = selection.getRangeAt(0)
    let node: Node | null = range.startContainer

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

  // Debounce refs
  const formatUpdateTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const placeholderDetectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Update current format - debounced
  const updateCurrentFormat = useCallback(() => {
    if (formatUpdateTimeoutRef.current) {
      clearTimeout(formatUpdateTimeoutRef.current)
    }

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

  // Handle editor input
  const handleEditorInput = useCallback(() => {
    setHasUnsavedChanges(true)

    if (placeholderDetectTimeoutRef.current) {
      clearTimeout(placeholderDetectTimeoutRef.current)
    }
    placeholderDetectTimeoutRef.current = setTimeout(() => {
      const content = editorRef.current?.innerText || ''
      detectPlaceholders(content)
    }, 500)
  }, [])

  // Detect placeholders
  const detectPlaceholders = useCallback((content: string) => {
    const regex = /@\{([^}]+)\}/g
    const matches = [...content.matchAll(regex)]
    const detected = matches.map((m) => m[1])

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

    if (newPlaceholders.length > 0) {
      setPlaceholders((prev) => [...prev, ...newPlaceholders])
    }
  }, [placeholders, tableColumns])

  // Handle @ key
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === '@' && tableColumns.length > 0) {
      e.preventDefault()
      const selection = window.getSelection()
      if (selection && selection.rangeCount > 0) {
        const range = selection.getRangeAt(0)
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

  // Insert placeholder
  const insertPlaceholderInternal = useCallback((columnName: string, fromSidePanel = false) => {
    const editor = editorRef.current
    if (!editor) return

    const displayName = columnName.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())

    const placeholderSpan = document.createElement('span')
    placeholderSpan.className = 'placeholder-tag'
    placeholderSpan.contentEditable = 'false'
    placeholderSpan.dataset.placeholder = columnName
    placeholderSpan.style.cssText = 'font-weight: 600; color: inherit; font-family: inherit; font-size: inherit; cursor: default; user-select: none;'
    placeholderSpan.textContent = `[${displayName}]`

    const spaceAfter = document.createTextNode('\u00A0')

    editor.focus()

    const selection = window.getSelection()
    if (!selection) return

    let range: Range

    if (savedSelectionRef.current) {
      selection.removeAllRanges()
      selection.addRange(savedSelectionRef.current)
      range = savedSelectionRef.current
      savedSelectionRef.current = null
    } else if (fromSidePanel || selection.rangeCount === 0) {
      range = document.createRange()
      range.selectNodeContents(editor)
      range.collapse(false)
      selection.removeAllRanges()
      selection.addRange(range)
    } else {
      range = selection.getRangeAt(0)
    }

    if (!range.collapsed) {
      range.deleteContents()
    }

    range.insertNode(spaceAfter)
    range.insertNode(placeholderSpan)

    const newRange = document.createRange()
    newRange.setStartAfter(spaceAfter)
    newRange.collapse(true)
    selection.removeAllRanges()
    selection.addRange(newRange)

    editor.focus()

    setShowPlaceholderDropdown(false)
    setHasUnsavedChanges(true)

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

  // Stable callback for side panel insert
  const handleInsertFromSidePanel = useCallback((columnName: string) => {
    insertPlaceholderInternal(columnName, true)
  }, [insertPlaceholderInternal])

  // Drag handlers
  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event
    if (active.data.current?.type === 'column') {
      setDraggedColumn(active.data.current.column)
    }
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setDraggedColumn(null)

    if (active.data.current?.type === 'column' && over?.id === 'document-editor') {
      const column = active.data.current.column as TableColumn
      insertPlaceholderInternal(column.name, true)
    }
  }

  // Toggle section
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

  // Handle letterhead upload
  const handleLetterheadUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      alert('Please select an image file')
      return
    }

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

    if (letterheadInputRef.current) {
      letterheadInputRef.current.value = ''
    }
  }

  // Remove letterhead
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

  // Cleanup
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
  const isLargeDatabase = totalColumnCount > LARGE_DATABASE_THRESHOLD

  // Filter columns
  const filteredColumns = useMemo(() => {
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

    return filtered.slice(0, MAX_DISPLAY_COLUMNS)
  }, [tableColumns, columnSearch, isLargeDatabase])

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

  // Group columns by table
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
      <div className="flex flex-col items-center justify-center h-screen bg-gradient-to-br from-slate-50 to-gray-100">
        <div className="relative">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-200">
            <FileIcon className="w-8 h-8 text-white" />
          </div>
          <div className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-white shadow flex items-center justify-center">
            <Loader2 className="w-4 h-4 text-indigo-600 animate-spin" />
          </div>
        </div>
        <p className="text-gray-500 text-sm mt-6 font-medium">Loading letter template...</p>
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
      <div className="h-screen -m-4 lg:-m-6 flex flex-col bg-slate-100">
        {/* Modern Header Bar */}
        <div className="flex-shrink-0 bg-white border-b border-gray-200/80 z-30 shadow-sm">
          {/* Title Row */}
          <div className="flex items-center h-14 px-4">
            <button
              onClick={() => navigate('/letters')}
              className="p-2 hover:bg-gray-100 rounded-xl transition-all duration-200 mr-3 group"
            >
              <ArrowLeft className="w-5 h-5 text-gray-400 group-hover:text-gray-600 transition-colors" />
            </button>

            {/* Logo/Icon */}
            <div className="relative mr-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-lg shadow-indigo-200/50">
                <FileIcon className="w-5 h-5 text-white" />
              </div>
              <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-emerald-400 border-2 border-white flex items-center justify-center">
                <Sparkles className="w-2.5 h-2.5 text-white" />
              </div>
            </div>

            {/* Title */}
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
                  className="text-lg font-semibold text-gray-900 bg-white border-2 border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 px-3 py-1 rounded-lg"
                  autoFocus
                />
              ) : (
                <button
                  onClick={() => setIsEditingTitle(true)}
                  className="text-lg font-semibold text-gray-900 hover:bg-gray-50 px-3 py-1 rounded-lg transition-all text-left group"
                >
                  {templateName || 'Untitled Letter'}
                  <span className="ml-2 text-xs text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity">Click to edit</span>
                </button>
              )}
            </div>

            {/* Status Badge */}
            {hasUnsavedChanges ? (
              <span className="ml-4 flex items-center gap-1.5 px-3 py-1 bg-amber-50 border border-amber-200/80 text-amber-700 text-xs font-medium rounded-full">
                <div className="w-1.5 h-1.5 bg-amber-500 rounded-full animate-pulse" />
                Unsaved changes
              </span>
            ) : saveSuccess ? (
              <span className="ml-4 flex items-center gap-1.5 px-3 py-1 bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-medium rounded-full">
                <Check className="w-3 h-3" />
                Saved
              </span>
            ) : null}

            <div className="flex-1" />

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              {!isNewTemplate && (
                <button
                  onClick={() => navigate(`/letters/${templateId}/generate`)}
                  className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl transition-all duration-200"
                >
                  <Send className="w-4 h-4" />
                  Generate Letters
                </button>
              )}

              <button
                onClick={() => setShowShareModal(true)}
                className="p-2.5 hover:bg-gray-100 rounded-xl transition-all duration-200"
                title="Export"
              >
                <FileDown className="w-5 h-5 text-gray-500" />
              </button>

              <button
                onClick={handleSave}
                disabled={isSaving || !hasUnsavedChanges}
                className={clsx(
                  'flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-xl transition-all duration-200',
                  hasUnsavedChanges
                    ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-200/50 hover:shadow-xl hover:shadow-indigo-300/50 hover:-translate-y-0.5'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                )}
              >
                {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {isSaving ? 'Saving...' : 'Save'}
              </button>

              <div className="w-px h-6 bg-gray-200 mx-1" />

              <button
                onClick={() => setShowSidePanel(!showSidePanel)}
                className={clsx(
                  'p-2.5 rounded-xl transition-all duration-200',
                  showSidePanel ? 'bg-indigo-50 text-indigo-600' : 'hover:bg-gray-100 text-gray-500'
                )}
                title={showSidePanel ? 'Hide Panel' : 'Show Panel'}
              >
                {showSidePanel ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Toolbar Row */}
          <div className="flex items-center h-11 px-3 gap-0.5 overflow-x-auto border-t border-gray-100 bg-gray-50/50">
            {/* Undo/Redo */}
            <div className="flex items-center gap-0.5 px-1">
              <button
                onClick={() => execCommand('undo')}
                className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-500 hover:text-gray-700"
                title="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('redo')}
                className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-500 hover:text-gray-700"
                title="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Zoom */}
            <div className="flex items-center gap-1 px-2 bg-white rounded-lg border border-gray-200/80 shadow-sm">
              <button
                onClick={() => setZoom(Math.max(50, zoom - 10))}
                className="p-1.5 hover:bg-gray-50 rounded-md transition-colors"
              >
                <ZoomOut className="w-3.5 h-3.5 text-gray-500" />
              </button>
              <span className="text-xs text-gray-600 w-10 text-center font-medium">{zoom}%</span>
              <button
                onClick={() => setZoom(Math.min(200, zoom + 10))}
                className="p-1.5 hover:bg-gray-50 rounded-md transition-colors"
              >
                <ZoomIn className="w-3.5 h-3.5 text-gray-500" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Font Family */}
            <select
              value={currentFormat.fontFamily}
              onChange={(e) => execCommand('fontName', e.target.value)}
              className="h-8 px-3 text-sm border border-gray-200/80 rounded-lg hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm min-w-[130px] font-medium text-gray-700"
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
              className="h-8 px-2 text-sm border border-gray-200/80 rounded-lg hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm w-16 font-medium text-gray-700"
            >
              {FONT_SIZES.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Text Formatting */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5">
              <button
                onClick={() => execCommand('bold')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.bold ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Bold (Ctrl+B)"
              >
                <Bold className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('italic')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.italic ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Italic (Ctrl+I)"
              >
                <Italic className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('underline')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.underline ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Underline (Ctrl+U)"
              >
                <Underline className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('strikeThrough')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.strikethrough ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Strikethrough"
              >
                <Strikethrough className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Text & Background Color */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5">
              <div className="relative">
                <input
                  type="color"
                  value={currentFormat.textColor}
                  onChange={(e) => execCommand('foreColor', e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  title="Text color"
                />
                <div className="p-2 hover:bg-gray-50 rounded-md transition-colors cursor-pointer">
                  <Type className="w-4 h-4 text-gray-600" />
                  <div
                    className="h-0.5 w-full mt-0.5 rounded-full"
                    style={{ backgroundColor: currentFormat.textColor }}
                  />
                </div>
              </div>

              <div className="relative">
                <input
                  type="color"
                  value={currentFormat.bgColor === 'transparent' ? '#ffffff' : currentFormat.bgColor}
                  onChange={(e) => execCommand('hiliteColor', e.target.value)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  title="Highlight color"
                />
                <div className="p-2 hover:bg-gray-50 rounded-md transition-colors cursor-pointer">
                  <Palette className="w-4 h-4 text-gray-600" />
                </div>
              </div>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Alignment */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5">
              <button
                onClick={() => execCommand('justifyLeft')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.textAlign === 'left' ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Align left"
              >
                <AlignLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('justifyCenter')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.textAlign === 'center' ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Align center"
              >
                <AlignCenter className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('justifyRight')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.textAlign === 'right' ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Align right"
              >
                <AlignRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('justifyFull')}
                className={clsx(
                  'p-2 rounded-md transition-all duration-200',
                  currentFormat.textAlign === 'justify' ? 'bg-indigo-100 text-indigo-700' : 'hover:bg-gray-50 text-gray-600'
                )}
                title="Justify"
              >
                <AlignJustify className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Lists */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5">
              <button
                onClick={() => execCommand('insertOrderedList')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Numbered list"
              >
                <ListOrdered className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('insertUnorderedList')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Bulleted list"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Insert Placeholder Button */}
            <button
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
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
                'flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg transition-all duration-200',
                tableColumns.length > 0
                  ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-md shadow-indigo-200/50 hover:shadow-lg hover:-translate-y-0.5'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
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
          <div className="flex-1 overflow-auto bg-gradient-to-br from-slate-100 via-gray-100 to-slate-200 flex justify-center py-8 px-4">
            <DroppableEditor id="document-editor">
              <div
                ref={documentRef}
                className="bg-white shadow-2xl shadow-gray-300/50 relative rounded-sm"
                style={{
                  width: `${pageDimensions.width * (zoom / 100)}px`,
                  minHeight: `${pageDimensions.height * (zoom / 100)}px`,
                  transform: `scale(1)`,
                  transformOrigin: 'top center',
                }}
              >
                {/* Letterhead Background */}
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
                    padding: `${(pageMargins.top + (letterhead.enabled ? letterhead.contentTopOffset : 0)) * (zoom / 100)}px ${pageMargins.right * (zoom / 100)}px ${pageMargins.bottom * (zoom / 100)}px ${pageMargins.left * (zoom / 100)}px`,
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
            <div className="w-80 bg-white border-l border-gray-200/80 flex flex-col overflow-hidden shadow-lg">
              {/* Panel Tabs */}
              <div className="flex border-b border-gray-200 bg-gradient-to-r from-gray-50 to-slate-50">
                {[
                  { id: 'data', label: 'Data', icon: Database, color: 'indigo' },
                  { id: 'layout', label: 'Layout', icon: Layout, color: 'purple' },
                  { id: 'page', label: 'Page', icon: Settings2, color: 'pink' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setActivePanelTab(tab.id as any)}
                    className={clsx(
                      'flex-1 flex flex-col items-center gap-1.5 py-3 text-xs font-medium transition-all duration-200 border-b-2',
                      activePanelTab === tab.id
                        ? `text-${tab.color}-600 border-${tab.color}-500 bg-white`
                        : 'text-gray-500 border-transparent hover:text-gray-700 hover:bg-white/50'
                    )}
                    style={activePanelTab === tab.id ? {
                      color: tab.color === 'indigo' ? '#4f46e5' : tab.color === 'purple' ? '#9333ea' : '#ec4899',
                      borderColor: tab.color === 'indigo' ? '#6366f1' : tab.color === 'purple' ? '#a855f7' : '#f472b6',
                    } : {}}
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
                  <div className="space-y-5">
                    {/* Data Source Selection */}
                    <div>
                      <button
                        onClick={() => toggleSection('database')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                      >
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-indigo-100 flex items-center justify-center">
                            <Database className="w-3.5 h-3.5 text-indigo-600" />
                          </div>
                          Data Source
                        </span>
                        {expandedSections.database ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </button>

                      {expandedSections.database && (
                        <div className="space-y-3">
                          {/* Data Source Type Toggle */}
                          <div className="flex rounded-xl border border-gray-200 p-1 bg-gray-50">
                            <button
                              onClick={() => {
                                setDataSourceType('table')
                                setTableColumns([])
                                setHasUnsavedChanges(true)
                              }}
                              className={clsx(
                                'flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-all duration-200',
                                dataSourceType === 'table'
                                  ? 'bg-white text-indigo-600 shadow-sm'
                                  : 'text-gray-500 hover:text-gray-700'
                              )}
                            >
                              <Table2 className="w-3.5 h-3.5" />
                              Database
                            </button>
                            <button
                              onClick={() => {
                                setDataSourceType('visualization')
                                setTableColumns([])
                                setHasUnsavedChanges(true)
                              }}
                              className={clsx(
                                'flex-1 flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-lg transition-all duration-200',
                                dataSourceType === 'visualization'
                                  ? 'bg-white text-indigo-600 shadow-sm'
                                  : 'text-gray-500 hover:text-gray-700'
                              )}
                            >
                              <BarChart3 className="w-3.5 h-3.5" />
                              Visualization
                            </button>
                          </div>

                          {/* Database Selection */}
                          {dataSourceType === 'table' && (
                            <>
                              <select
                                value={databaseId || ''}
                                onChange={(e) => {
                                  const newDbId = e.target.value ? Number(e.target.value) : null
                                  setDatabaseId(newDbId)
                                  setTableColumns([])
                                  setHasUnsavedChanges(true)
                                }}
                                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm"
                              >
                                <option value="">Select database...</option>
                                {databases.map((db: MetabaseDatabase) => (
                                  <option key={db.id} value={db.id}>{db.name}</option>
                                ))}
                              </select>

                              {databaseId && databaseMetadata && (
                                <div className="flex items-center gap-2 p-3 bg-gradient-to-r from-emerald-50 to-green-50 rounded-xl border border-emerald-200/80">
                                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                                    <Check className="w-4 h-4 text-emerald-600" />
                                  </div>
                                  <div>
                                    <p className="text-xs font-medium text-emerald-700">Connected</p>
                                    <p className="text-xs text-emerald-600">{totalTableCount} tables, {totalColumnCount.toLocaleString()} fields</p>
                                  </div>
                                </div>
                              )}
                              {isLargeDatabase && (
                                <div className="p-3 bg-amber-50 rounded-xl border border-amber-200/80">
                                  <p className="text-xs text-amber-700 font-medium">Large database detected</p>
                                  <p className="text-xs text-amber-600 mt-0.5">Type to search fields for better performance</p>
                                </div>
                              )}
                            </>
                          )}

                          {/* Visualization Selection */}
                          {dataSourceType === 'visualization' && (
                            <>
                              <select
                                value={visualizationId || ''}
                                onChange={(e) => {
                                  const newVizId = e.target.value ? Number(e.target.value) : null
                                  setVisualizationId(newVizId)
                                  setTableColumns([])
                                  setHasUnsavedChanges(true)
                                }}
                                className="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm"
                              >
                                <option value="">Select visualization...</option>
                                {visualizations.map((viz: Visualization) => (
                                  <option key={viz.id} value={viz.id}>{viz.name}</option>
                                ))}
                              </select>

                              {visualizationId && isLoadingVizColumns && (
                                <div className="flex items-center gap-2 p-3 bg-blue-50 rounded-xl border border-blue-200/80">
                                  <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                                  <span className="text-xs text-blue-600 font-medium">Loading columns...</span>
                                </div>
                              )}

                              {visualizationId && visualizationColumnsData && !isLoadingVizColumns && (
                                <div className="flex items-center gap-2 p-3 bg-gradient-to-r from-emerald-50 to-green-50 rounded-xl border border-emerald-200/80">
                                  <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center">
                                    <Check className="w-4 h-4 text-emerald-600" />
                                  </div>
                                  <div>
                                    <p className="text-xs font-medium text-emerald-700">Connected</p>
                                    <p className="text-xs text-emerald-600">{visualizationColumnsData.columns.length} fields available</p>
                                  </div>
                                </div>
                              )}

                              <div className="p-3 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-200/80">
                                <p className="text-xs text-indigo-700 font-medium">Pro tip</p>
                                <p className="text-xs text-indigo-600 mt-0.5">Visualizations let you use complex queries with JOINs</p>
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Columns/Fields */}
                    {(totalColumnCount > 0 || tableColumns.length > 0) && (
                      <div>
                        <button
                          onClick={() => toggleSection('columns')}
                          className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                        >
                          <span className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center">
                              <Columns className="w-3.5 h-3.5 text-purple-600" />
                            </div>
                            Available Fields
                            <span className="text-xs font-normal px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">
                              {dataSourceType === 'visualization' ? tableColumns.length : totalColumnCount.toLocaleString()}
                            </span>
                          </span>
                          {expandedSections.columns ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                        </button>

                        {expandedSections.columns && (
                          <div className="space-y-3">
                            <div className="relative">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                              <input
                                type="text"
                                value={columnSearch}
                                onChange={(e) => setColumnSearch(e.target.value)}
                                placeholder={isLargeDatabase && dataSourceType === 'table' ? "Type to search fields..." : "Search fields..."}
                                className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm"
                              />
                            </div>

                            {/* Large database search prompt */}
                            {isLargeDatabase && dataSourceType === 'table' && columnSearch.length < 2 && (
                              <div className="text-center py-8">
                                <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                                  <Search className="w-6 h-6 text-gray-400" />
                                </div>
                                <p className="text-sm font-medium text-gray-600">Type to search</p>
                                <p className="text-xs text-gray-400 mt-1">{totalColumnCount.toLocaleString()} fields available</p>
                              </div>
                            )}

                            {/* Results info */}
                            {filteredColumns.length > 0 && (
                              <div className="flex items-center justify-between text-xs px-1">
                                <span className="text-gray-500">Showing {filteredColumns.length} fields</span>
                                {hasMoreResults && <span className="text-amber-600 font-medium">Refine search</span>}
                              </div>
                            )}

                            {/* Column list */}
                            {filteredColumns.length > 0 && (
                              <VirtualizedColumnList
                                columns={filteredColumns}
                                groupedColumns={groupedColumns}
                                onInsertColumn={handleInsertFromSidePanel}
                              />
                            )}

                            {/* No results */}
                            {columnSearch.length >= 2 && filteredColumns.length === 0 && (
                              <div className="text-center py-6">
                                <p className="text-sm text-gray-500">No fields found for "{columnSearch}"</p>
                              </div>
                            )}

                            <p className="text-xs text-gray-400 flex items-center gap-1.5 px-1">
                              <Grip className="w-3 h-3" />
                              Click + or type @ in editor to insert
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Placeholders Section - Always visible */}
                    <div>
                      <button
                        onClick={() => toggleSection('placeholders')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                      >
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-pink-100 flex items-center justify-center">
                            <Type className="w-3.5 h-3.5 text-pink-600" />
                          </div>
                          Placeholders
                          {placeholders.length > 0 && (
                            <span className="text-xs font-normal px-2 py-0.5 bg-pink-100 text-pink-600 rounded-full">
                              {placeholders.length}
                            </span>
                          )}
                        </span>
                        {expandedSections.placeholders ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </button>

                      {expandedSections.placeholders && (
                        <div className="space-y-3">
                          {/* Add Manual Placeholder Button */}
                          <button
                            onClick={() => setShowAddManualModal(true)}
                            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 border-2 border-dashed border-gray-300 rounded-xl text-sm font-medium text-gray-600 hover:border-violet-400 hover:text-violet-600 hover:bg-violet-50/50 transition-all group"
                          >
                            <Plus className="w-4 h-4 group-hover:scale-110 transition-transform" />
                            Add Manual Field
                          </button>

                          {/* Placeholder Stats */}
                          {placeholders.length > 0 && (
                            <div className="flex gap-2 text-xs">
                              <div className="flex items-center gap-1.5 px-2 py-1 bg-emerald-50 text-emerald-700 rounded-lg">
                                <Database className="w-3 h-3" />
                                <span>{placeholders.filter(p => p.type === 'database').length} DB</span>
                              </div>
                              <div className="flex items-center gap-1.5 px-2 py-1 bg-violet-50 text-violet-700 rounded-lg">
                                <Pencil className="w-3 h-3" />
                                <span>{placeholders.filter(p => p.type === 'manual').length} Manual</span>
                              </div>
                            </div>
                          )}

                          {/* Placeholder List */}
                          {placeholders.length === 0 ? (
                            <div className="text-center py-6 text-gray-400">
                              <FileQuestion className="w-8 h-8 mx-auto mb-2 opacity-50" />
                              <p className="text-xs">No placeholders yet</p>
                              <p className="text-xs mt-1">Type @{'{name}'} in editor or add manual field</p>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {placeholders.map((placeholder) => {
                                const isDatabase = placeholder.type === 'database'
                                const isGlobal = placeholder.scope === 'global' || !placeholder.scope
                                return (
                                  <div
                                    key={placeholder.name}
                                    className={clsx(
                                      'p-3 rounded-xl border transition-all',
                                      isDatabase
                                        ? 'bg-gradient-to-r from-emerald-50/80 to-green-50/50 border-emerald-200/80'
                                        : 'bg-gradient-to-r from-violet-50/80 to-purple-50/50 border-violet-200/80'
                                    )}
                                  >
                                    {/* Header Row */}
                                    <div className="flex items-center justify-between mb-2">
                                      <div className="flex items-center gap-2">
                                        <div className={clsx(
                                          'w-5 h-5 rounded-md flex items-center justify-center',
                                          isDatabase ? 'bg-emerald-100' : 'bg-violet-100'
                                        )}>
                                          {isDatabase ? (
                                            <Database className="w-3 h-3 text-emerald-600" />
                                          ) : (
                                            <Pencil className="w-3 h-3 text-violet-600" />
                                          )}
                                        </div>
                                        <code className={clsx(
                                          'text-xs font-semibold px-2 py-0.5 rounded-md',
                                          isDatabase ? 'text-emerald-700 bg-emerald-100' : 'text-violet-700 bg-violet-100'
                                        )}>
                                          @{'{' + placeholder.name + '}'}
                                        </code>
                                      </div>
                                      <button
                                        onClick={() => removePlaceholder(placeholder.name)}
                                        className="p-1 hover:bg-red-100 rounded-lg transition-colors group"
                                      >
                                        <X className="w-3.5 h-3.5 text-gray-400 group-hover:text-red-500" />
                                      </button>
                                    </div>

                                    {/* Type Toggle */}
                                    <div className="flex items-center gap-2 mb-2">
                                      <button
                                        onClick={() => updatePlaceholder(placeholder.name, {
                                          type: 'database',
                                          scope: undefined,
                                        })}
                                        className={clsx(
                                          'flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all',
                                          isDatabase
                                            ? 'bg-emerald-500 text-white shadow-sm'
                                            : 'bg-white/80 text-gray-600 hover:bg-emerald-50 border border-gray-200'
                                        )}
                                      >
                                        <Database className="w-3 h-3" />
                                        Database
                                      </button>
                                      <button
                                        onClick={() => updatePlaceholder(placeholder.name, {
                                          type: 'manual',
                                          scope: 'global',
                                        })}
                                        className={clsx(
                                          'flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all',
                                          !isDatabase
                                            ? 'bg-violet-500 text-white shadow-sm'
                                            : 'bg-white/80 text-gray-600 hover:bg-violet-50 border border-gray-200'
                                        )}
                                      >
                                        <Pencil className="w-3 h-3" />
                                        Manual
                                      </button>
                                    </div>

                                    {/* Scope Selection for Manual */}
                                    {!isDatabase && (
                                      <div className="flex items-center gap-2">
                                        <button
                                          onClick={() => updatePlaceholder(placeholder.name, { scope: 'global' })}
                                          className={clsx(
                                            'flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all',
                                            isGlobal
                                              ? 'bg-amber-100 text-amber-700 border border-amber-200'
                                              : 'bg-white/80 text-gray-500 hover:bg-amber-50 border border-gray-200'
                                          )}
                                        >
                                          <Globe className="w-3 h-3" />
                                          Same for All
                                        </button>
                                        <button
                                          onClick={() => updatePlaceholder(placeholder.name, { scope: 'per_employee' })}
                                          className={clsx(
                                            'flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-all',
                                            !isGlobal
                                              ? 'bg-indigo-100 text-indigo-700 border border-indigo-200'
                                              : 'bg-white/80 text-gray-500 hover:bg-indigo-50 border border-gray-200'
                                          )}
                                        >
                                          <Users className="w-3 h-3" />
                                          Per Recipient
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Layout Tab */}
                {activePanelTab === 'layout' && (
                  <div className="space-y-5">
                    {/* Letterhead Section */}
                    <div>
                      <button
                        onClick={() => toggleSection('letterhead')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                      >
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-purple-100 flex items-center justify-center">
                            <ImageIcon className="w-3.5 h-3.5 text-purple-600" />
                          </div>
                          Letterhead Background
                        </span>
                        {expandedSections.letterhead ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </button>

                      {expandedSections.letterhead && (
                        <div className="space-y-3">
                          {letterhead.backgroundImage ? (
                            <div className="relative group">
                              <img
                                src={letterhead.backgroundImage}
                                alt="Letterhead"
                                className="w-full h-auto rounded-xl border border-gray-200 object-contain shadow-sm"
                                style={{ maxHeight: '180px' }}
                              />
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center">
                                <button
                                  onClick={removeLetterhead}
                                  className="p-2 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-colors shadow-lg"
                                  title="Remove letterhead"
                                >
                                  <Trash2 className="w-5 h-5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => letterheadInputRef.current?.click()}
                              className="w-full flex flex-col items-center justify-center gap-3 p-8 border-2 border-dashed border-gray-300 rounded-xl hover:border-indigo-400 hover:bg-indigo-50/30 transition-all duration-200 group"
                            >
                              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-100 to-indigo-100 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Upload className="w-7 h-7 text-indigo-500" />
                              </div>
                              <div className="text-center">
                                <span className="text-sm font-medium text-gray-700 block">Upload Letterhead</span>
                                <span className="text-xs text-gray-400 mt-1 block">PNG, JPG up to 10MB</span>
                              </div>
                            </button>
                          )}
                          <input
                            ref={letterheadInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLetterheadUpload}
                            className="hidden"
                          />

                          {letterhead.backgroundImage && (
                            <div className="space-y-4 pt-2">
                              <div className="flex items-center justify-between">
                                <label className="text-sm text-gray-600 font-medium">Enable letterhead</label>
                                <button
                                  onClick={() => {
                                    setLetterhead(prev => ({ ...prev, enabled: !prev.enabled }))
                                    setHasUnsavedChanges(true)
                                  }}
                                  className={clsx(
                                    'relative w-12 h-6 rounded-full transition-colors duration-200',
                                    letterhead.enabled ? 'bg-indigo-500' : 'bg-gray-300'
                                  )}
                                >
                                  <span
                                    className={clsx(
                                      'absolute top-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200',
                                      letterhead.enabled ? 'translate-x-6' : 'translate-x-0.5'
                                    )}
                                  />
                                </button>
                              </div>

                              <div>
                                <label className="flex items-center justify-between text-sm text-gray-600 font-medium mb-2">
                                  <span>Opacity</span>
                                  <span className="text-indigo-600">{letterhead.opacity}%</span>
                                </label>
                                <input
                                  type="range"
                                  value={letterhead.opacity}
                                  onChange={(e) => {
                                    setLetterhead(prev => ({ ...prev, opacity: Number(e.target.value) }))
                                    setHasUnsavedChanges(true)
                                  }}
                                  min={10}
                                  max={100}
                                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                />
                              </div>

                              <div>
                                <label className="flex items-center justify-between text-sm text-gray-600 font-medium mb-2">
                                  <span>Content Top Offset</span>
                                  <span className="text-indigo-600">{letterhead.contentTopOffset}px</span>
                                </label>
                                <input
                                  type="range"
                                  value={letterhead.contentTopOffset}
                                  onChange={(e) => {
                                    setLetterhead(prev => ({ ...prev, contentTopOffset: Number(e.target.value) }))
                                    setHasUnsavedChanges(true)
                                  }}
                                  min={0}
                                  max={300}
                                  className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                />
                                <p className="text-xs text-gray-500 mt-1">
                                  Extra space from top margin to avoid letterhead overlap
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="p-4 bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-200/80">
                      <div className="flex gap-3">
                        <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center flex-shrink-0">
                          <Sparkles className="w-4 h-4 text-indigo-600" />
                        </div>
                        <p className="text-xs text-indigo-700 leading-relaxed">
                          Upload your letterhead design as a full-page background. Your letter content will appear on top of the image.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Page Tab */}
                {activePanelTab === 'page' && (
                  <div className="space-y-5">
                    {/* Page Size */}
                    <div>
                      <button
                        onClick={() => toggleSection('pageSize')}
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                      >
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-pink-100 flex items-center justify-center">
                            <FileType className="w-3.5 h-3.5 text-pink-600" />
                          </div>
                          Page Size
                        </span>
                        {expandedSections.pageSize ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </button>

                      {expandedSections.pageSize && (
                        <div className="space-y-3">
                          <div className="space-y-2">
                            {Object.entries(PAGE_SIZES).map(([key, value]) => (
                              <label
                                key={key}
                                className={clsx(
                                  'flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all duration-200',
                                  pageSize === key
                                    ? 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 hover:border-gray-300 bg-white hover:bg-gray-50'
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
                                  className="w-4 h-4 text-indigo-600 focus:ring-indigo-500"
                                />
                                <div className="flex-1">
                                  <span className="text-sm font-medium text-gray-700">{value.label}</span>
                                  <span className="text-xs text-gray-400 ml-2">{value.desc}</span>
                                </div>
                              </label>
                            ))}
                          </div>

                          <div className="pt-2">
                            <label className="block text-sm font-medium text-gray-600 mb-2">Orientation</label>
                            <div className="flex gap-2">
                              <button
                                onClick={() => {
                                  setPageOrientation('portrait')
                                  setHasUnsavedChanges(true)
                                }}
                                className={clsx(
                                  'flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium border rounded-xl transition-all duration-200',
                                  pageOrientation === 'portrait'
                                    ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                                )}
                              >
                                <div className="w-4 h-5 border-2 border-current rounded" />
                                Portrait
                              </button>
                              <button
                                onClick={() => {
                                  setPageOrientation('landscape')
                                  setHasUnsavedChanges(true)
                                }}
                                className={clsx(
                                  'flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium border rounded-xl transition-all duration-200',
                                  pageOrientation === 'landscape'
                                    ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-2 ring-indigo-500/20'
                                    : 'border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                                )}
                              >
                                <div className="w-5 h-4 border-2 border-current rounded" />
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
                        className="flex items-center justify-between w-full text-sm font-semibold text-gray-900 mb-3"
                      >
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-amber-100 flex items-center justify-center">
                            <Move className="w-3.5 h-3.5 text-amber-600" />
                          </div>
                          Margins (px)
                        </span>
                        {expandedSections.margins ? <ChevronDown className="w-4 h-4 text-gray-400" /> : <ChevronRight className="w-4 h-4 text-gray-400" />}
                      </button>

                      {expandedSections.margins && (
                        <div className="grid grid-cols-2 gap-3">
                          {['top', 'right', 'bottom', 'left'].map((side) => (
                            <div key={side}>
                              <label className="block text-xs text-gray-500 mb-1.5 capitalize font-medium">{side}</label>
                              <input
                                type="number"
                                value={pageMargins[side as keyof typeof pageMargins]}
                                onChange={(e) => {
                                  setPageMargins({ ...pageMargins, [side]: Number(e.target.value) })
                                  setHasUnsavedChanges(true)
                                }}
                                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Zoom */}
                    <div>
                      <label className="flex items-center justify-between text-sm font-semibold text-gray-900 mb-3">
                        <span className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-lg bg-cyan-100 flex items-center justify-center">
                            <ZoomIn className="w-3.5 h-3.5 text-cyan-600" />
                          </div>
                          Zoom Level
                        </span>
                        <span className="text-indigo-600 font-medium">{zoom}%</span>
                      </label>
                      <input
                        type="range"
                        min="50"
                        max="200"
                        value={zoom}
                        onChange={(e) => setZoom(Number(e.target.value))}
                        className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                      />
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

        {/* Add Manual Placeholder Modal */}
        {showAddManualModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
              {/* Header */}
              <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-purple-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-violet-100 rounded-xl flex items-center justify-center">
                      <Pencil className="w-5 h-5 text-violet-600" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Add Manual Field</h3>
                      <p className="text-xs text-gray-500">Create a field you'll fill during generation</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowAddManualModal(false)
                      setNewManualPlaceholder({ name: '', scope: 'global', inputType: 'text' })
                    }}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5 text-gray-400" />
                  </button>
                </div>
              </div>

              {/* Body */}
              <div className="p-6 space-y-5">
                {/* Field Name */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Field Name <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newManualPlaceholder.name}
                    onChange={(e) => setNewManualPlaceholder({
                      ...newManualPlaceholder,
                      name: e.target.value.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '')
                    })}
                    placeholder="e.g., custom_note, issue_date"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
                    autoFocus
                  />
                  {newManualPlaceholder.name && (
                    <p className="mt-2 text-xs text-gray-500">
                      Will appear as: <code className="px-1.5 py-0.5 bg-violet-100 text-violet-700 rounded font-mono">@{'{' + newManualPlaceholder.name + '}'}</code>
                    </p>
                  )}
                </div>

                {/* Scope Selection */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    When do you fill this value?
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      onClick={() => setNewManualPlaceholder({ ...newManualPlaceholder, scope: 'global' })}
                      className={clsx(
                        'flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all',
                        newManualPlaceholder.scope === 'global'
                          ? 'border-amber-400 bg-amber-50'
                          : 'border-gray-200 hover:border-amber-300 hover:bg-amber-50/50'
                      )}
                    >
                      <div className={clsx(
                        'w-10 h-10 rounded-lg flex items-center justify-center',
                        newManualPlaceholder.scope === 'global' ? 'bg-amber-100' : 'bg-gray-100'
                      )}>
                        <Globe className={clsx(
                          'w-5 h-5',
                          newManualPlaceholder.scope === 'global' ? 'text-amber-600' : 'text-gray-400'
                        )} />
                      </div>
                      <div className="text-center">
                        <span className={clsx(
                          'text-sm font-semibold block',
                          newManualPlaceholder.scope === 'global' ? 'text-amber-700' : 'text-gray-700'
                        )}>Same for All</span>
                        <span className="text-xs text-gray-500">Enter once, applies to all letters</span>
                      </div>
                    </button>
                    <button
                      onClick={() => setNewManualPlaceholder({ ...newManualPlaceholder, scope: 'per_employee' })}
                      className={clsx(
                        'flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all',
                        newManualPlaceholder.scope === 'per_employee'
                          ? 'border-indigo-400 bg-indigo-50'
                          : 'border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/50'
                      )}
                    >
                      <div className={clsx(
                        'w-10 h-10 rounded-lg flex items-center justify-center',
                        newManualPlaceholder.scope === 'per_employee' ? 'bg-indigo-100' : 'bg-gray-100'
                      )}>
                        <Users className={clsx(
                          'w-5 h-5',
                          newManualPlaceholder.scope === 'per_employee' ? 'text-indigo-600' : 'text-gray-400'
                        )} />
                      </div>
                      <div className="text-center">
                        <span className={clsx(
                          'text-sm font-semibold block',
                          newManualPlaceholder.scope === 'per_employee' ? 'text-indigo-700' : 'text-gray-700'
                        )}>Per Recipient</span>
                        <span className="text-xs text-gray-500">Different value for each letter</span>
                      </div>
                    </button>
                  </div>
                </div>

                {/* Input Type (optional hint) */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Input Type <span className="text-gray-400 font-normal">(hint for generation)</span>
                  </label>
                  <div className="flex gap-2">
                    {[
                      { value: 'text', label: 'Text', icon: Type },
                      { value: 'date', label: 'Date', icon: Calendar },
                      { value: 'textarea', label: 'Long Text', icon: AlignVerticalJustifyStart },
                    ].map(({ value, label, icon: Icon }) => (
                      <button
                        key={value}
                        onClick={() => setNewManualPlaceholder({ ...newManualPlaceholder, inputType: value as any })}
                        className={clsx(
                          'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                          newManualPlaceholder.inputType === value
                            ? 'bg-gray-900 text-white'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-end gap-3">
                <button
                  onClick={() => {
                    setShowAddManualModal(false)
                    setNewManualPlaceholder({ name: '', scope: 'global', inputType: 'text' })
                  }}
                  className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (!newManualPlaceholder.name.trim()) return
                    // Check if placeholder already exists
                    if (placeholders.find(p => p.name === newManualPlaceholder.name)) {
                      alert('A placeholder with this name already exists')
                      return
                    }
                    // Add placeholder
                    setPlaceholders([
                      ...placeholders,
                      {
                        name: newManualPlaceholder.name,
                        type: 'manual',
                        scope: newManualPlaceholder.scope,
                        inputType: newManualPlaceholder.inputType,
                      }
                    ])
                    // Insert into editor
                    insertPlaceholderInternal(newManualPlaceholder.name, true)
                    // Reset and close
                    setNewManualPlaceholder({ name: '', scope: 'global', inputType: 'text' })
                    setShowAddManualModal(false)
                    setHasUnsavedChanges(true)
                  }}
                  disabled={!newManualPlaceholder.name.trim()}
                  className={clsx(
                    'px-5 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-2',
                    newManualPlaceholder.name.trim()
                      ? 'bg-violet-600 text-white hover:bg-violet-700 shadow-lg shadow-violet-200'
                      : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                  )}
                >
                  <Plus className="w-4 h-4" />
                  Add & Insert
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Drag Overlay */}
        <DragOverlay>
          {draggedColumn && (
            <div className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl shadow-xl">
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
        'transition-all duration-200',
        isOver && 'ring-4 ring-indigo-400/50 ring-offset-4 ring-offset-slate-100'
      )}
    >
      {children}
    </div>
  )
}

// Optimized Column List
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
    <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
      {Object.entries(groupedColumns).map(([tableName, cols]) => (
        <div key={tableName}>
          <div className="flex items-center gap-2 mb-2 sticky top-0 bg-white py-1 z-10">
            <Table2 className="w-3 h-3 text-gray-400" />
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider truncate">{tableName}</span>
          </div>
          <div className="space-y-1.5">
            {cols.map((col) => {
              const TypeIcon = getColumnTypeIcon(col.base_type)
              return (
                <div
                  key={`${tableName}-${col.name}`}
                  className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-xl hover:border-indigo-300 hover:bg-indigo-50/30 transition-all duration-200 group cursor-pointer"
                  onClick={() => onInsertColumn(col.name)}
                >
                  <div className="w-6 h-6 rounded-lg bg-gray-100 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                    <TypeIcon className="w-3.5 h-3.5 text-gray-500 group-hover:text-indigo-600 transition-colors" />
                  </div>
                  <span className="text-sm text-gray-700 truncate flex-1 group-hover:text-indigo-700 transition-colors" title={`${col.table_name}.${col.name}`}>
                    {col.display_name}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onInsertColumn(col.name)
                    }}
                    className="p-1 opacity-0 group-hover:opacity-100 bg-indigo-100 hover:bg-indigo-200 rounded-lg transition-all"
                    title="Insert field"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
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

// Placeholder Dropdown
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

  const { filtered, groupedColumns, hasMore } = useMemo(() => {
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
        className="fixed bg-white rounded-2xl shadow-2xl border border-gray-200/80 w-80 z-50 overflow-hidden"
        style={{
          left: Math.min(position.x, window.innerWidth - 340),
          top: Math.min(position.y, window.innerHeight - 400),
        }}
      >
        <div className="p-3 border-b border-gray-100 bg-gradient-to-r from-gray-50 to-slate-50">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isLargeDataset ? "Type to search fields..." : "Search fields..."}
              className="w-full pl-9 pr-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm"
            />
          </div>
        </div>
        <div className="max-h-72 overflow-y-auto">
          {isLargeDataset && search.length < 2 ? (
            <div className="text-center py-8">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Search className="w-6 h-6 text-gray-400" />
              </div>
              <p className="text-sm font-medium text-gray-600">Type to search</p>
              <p className="text-xs text-gray-400 mt-1">{columns.length.toLocaleString()} fields available</p>
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">No fields found</p>
          ) : (
            <>
              {Object.entries(groupedColumns).map(([tableName, cols]) => (
                <div key={tableName}>
                  <div className="sticky top-0 bg-gradient-to-r from-gray-50 to-slate-50 px-3 py-2 border-b border-gray-100 flex items-center gap-2">
                    <Table2 className="w-3 h-3 text-gray-400" />
                    <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider truncate">{tableName}</span>
                  </div>
                  {cols.map((col) => {
                    const TypeIcon = getColumnTypeIcon(col.base_type)
                    return (
                      <button
                        key={`${tableName}-${col.name}`}
                        onClick={() => onSelect(col.name)}
                        className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-indigo-50 transition-colors text-left group"
                      >
                        <div className="w-7 h-7 rounded-lg bg-gray-100 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                          <TypeIcon className="w-4 h-4 text-gray-500 group-hover:text-indigo-600 transition-colors" />
                        </div>
                        <span className="text-sm text-gray-700 truncate flex-1 group-hover:text-indigo-700 transition-colors">{col.display_name}</span>
                        <code className="text-xs text-indigo-500 font-mono bg-indigo-50 px-2 py-0.5 rounded-md flex-shrink-0">
                          @{col.name}
                        </code>
                      </button>
                    )
                  })}
                </div>
              ))}
              {hasMore && (
                <div className="text-xs text-amber-600 text-center py-3 bg-amber-50 border-t border-amber-100 font-medium">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-6 border-b border-gray-200 bg-gradient-to-r from-gray-50 to-slate-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center shadow-lg shadow-indigo-200/50">
                <Download className="w-5 h-5 text-white" />
              </div>
              <h2 className="text-lg font-semibold text-gray-900">Export Document</h2>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-xl transition-colors">
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>
        </div>

        <div className="p-6">
          <button
            onClick={handlePDFExport}
            disabled={isExporting}
            className="w-full flex items-center justify-center gap-3 px-6 py-4 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-xl hover:shadow-lg hover:shadow-indigo-200/50 transition-all duration-200 font-medium disabled:opacity-50"
          >
            {isExporting ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <FileDown className="w-5 h-5" />
            )}
            {isExporting ? 'Exporting...' : 'Download as PDF'}
          </button>

          <p className="text-xs text-gray-400 text-center mt-4">
            Export your letter template as a PDF file
          </p>
        </div>
      </div>
    </div>
  )
}
