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
  Search,
  Hash,
  Calendar,
  ToggleLeft,
  Palette,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Superscript,
  Subscript,
  RemoveFormatting,
  Table2,
  Undo2,
  Redo2,
  ListOrdered,
  List,
  Plus,
  FileDown,
  Upload,
  Trash2,
  Sparkles,
  Check,
  BarChart3,
  Settings2,
  Users,
  Globe,
  Pencil,
  Library,
  FolderOpen,
  Image as ImageIcon,
  AlignVerticalJustifyStart,
  ChevronDown,
  Space,
  MoveVertical,
  Indent,
  Outdent,
  Grid3X3,
  Rows3,
  Columns3,
  SeparatorHorizontal,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService, LetterheadSummary, CustomPlaceholder } from '../services/letterService'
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

  // Panel state - Two panel layout
  const [showLeftPanel, setShowLeftPanel] = useState(true)
  const [showRightPanel, setShowRightPanel] = useState(true)

  // Placeholder dropdown
  const [showPlaceholderDropdown, setShowPlaceholderDropdown] = useState(false)
  const [placeholderDropdownPosition, setPlaceholderDropdownPosition] = useState({ x: 0, y: 0 })
  const [placeholderSearchInDropdown, setPlaceholderSearchInDropdown] = useState('')
  const savedSelectionRef = useRef<Range | null>(null)
  const recentlyInsertedRef = useRef<Set<string>>(new Set()) // Track recently inserted to prevent duplicates

  // Drag state
  const [draggedColumn, setDraggedColumn] = useState<TableColumn | null>(null)

  // Manual placeholder modal state
  const [showAddManualModal, setShowAddManualModal] = useState(false)
  const [newManualPlaceholder, setNewManualPlaceholder] = useState({
    name: '',
    scope: 'global' as 'global' | 'per_employee',
    inputType: 'text' as 'text' | 'date' | 'textarea',
  })

  // Letterhead library modal state
  const [showLetterheadLibrary, setShowLetterheadLibrary] = useState(false)
  const [letterheadLibraryTab, setLetterheadLibraryTab] = useState<'library' | 'upload'>('library')
  const [uploadToLibrary, setUploadToLibrary] = useState(true)
  const [newLetterheadName, setNewLetterheadName] = useState('')
  const [newLetterheadDescription, setNewLetterheadDescription] = useState('')
  const [pendingLetterheadImage, setPendingLetterheadImage] = useState<string | null>(null)
  const [isSavingLetterhead, setIsSavingLetterhead] = useState(false)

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

  // Fetch letterhead library
  const { data: letterheadLibrary = [], isLoading: isLoadingLetterheads, refetch: refetchLetterheads } = useQuery({
    queryKey: ['letterheads'],
    queryFn: () => letterService.listLetterheads(),
  })

  // Fetch custom placeholders library
  const { data: customPlaceholderLibrary = [], refetch: refetchCustomPlaceholders } = useQuery({
    queryKey: ['custom-placeholders'],
    queryFn: () => letterService.listCustomPlaceholders(),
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
        // Support both new (backgroundImage) and old (headerImage) field names
        const bgImage = template.header_footer.backgroundImage || template.header_footer.headerImage || null
        console.log('Loading letterhead from template:', bgImage ? `${bgImage.substring(0, 50)}...` : 'null')
        setLetterhead({
          backgroundImage: bgImage,
          enabled: template.header_footer.enabled ?? template.header_footer.headerEnabled ?? !!bgImage,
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

  // Delete custom placeholder mutation
  const deleteCustomPlaceholderMutation = useMutation({
    mutationFn: (id: number) => letterService.deleteCustomPlaceholder(id),
    onSuccess: () => {
      refetchCustomPlaceholders()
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

  // Table functions
  const insertTable = (rows: number, cols: number) => {
    const table = document.createElement('table')
    table.style.cssText = 'border-collapse: collapse; width: 100%; margin: 10px 0;'
    table.setAttribute('data-resizable', 'true')

    for (let i = 0; i < rows; i++) {
      const tr = document.createElement('tr')
      for (let j = 0; j < cols; j++) {
        const td = document.createElement('td')
        td.style.cssText = 'border: 1px solid #ccc; padding: 8px; min-width: 50px;'
        td.innerHTML = '&nbsp;'
        tr.appendChild(td)
      }
      table.appendChild(tr)
    }

    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(table)
      range.setStartAfter(table)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    }
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  const getSelectedTable = (): HTMLTableElement | null => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return null
    const node = selection.anchorNode
    const element = node?.nodeType === 3 ? node.parentElement : node as HTMLElement
    return element?.closest('table') as HTMLTableElement | null
  }

  const getSelectedCell = (): HTMLTableCellElement | null => {
    const selection = window.getSelection()
    if (!selection || selection.rangeCount === 0) return null
    const node = selection.anchorNode
    const element = node?.nodeType === 3 ? node.parentElement : node as HTMLElement
    return element?.closest('td, th') as HTMLTableCellElement | null
  }

  const deleteTable = () => {
    const table = getSelectedTable()
    if (table) {
      table.remove()
      setHasUnsavedChanges(true)
    }
  }

  const addTableRow = (position: 'above' | 'below') => {
    const cell = getSelectedCell()
    if (!cell) return
    const row = cell.closest('tr')
    if (!row) return

    const newRow = document.createElement('tr')
    const cellCount = row.cells.length
    for (let i = 0; i < cellCount; i++) {
      const td = document.createElement('td')
      td.style.cssText = 'border: 1px solid #ccc; padding: 8px; min-width: 50px;'
      td.innerHTML = '&nbsp;'
      newRow.appendChild(td)
    }

    if (position === 'above') {
      row.parentNode?.insertBefore(newRow, row)
    } else {
      row.parentNode?.insertBefore(newRow, row.nextSibling)
    }
    setHasUnsavedChanges(true)
  }

  const deleteTableRow = () => {
    const cell = getSelectedCell()
    if (!cell) return
    const row = cell.closest('tr')
    const table = cell.closest('table')
    if (row && table && table.rows.length > 1) {
      row.remove()
      setHasUnsavedChanges(true)
    }
  }

  const addTableColumn = (position: 'left' | 'right') => {
    const cell = getSelectedCell()
    if (!cell) return
    const table = cell.closest('table')
    if (!table) return

    const cellIndex = cell.cellIndex
    const insertIndex = position === 'left' ? cellIndex : cellIndex + 1

    Array.from(table.rows).forEach(row => {
      const newCell = document.createElement('td')
      newCell.style.cssText = 'border: 1px solid #ccc; padding: 8px; min-width: 50px;'
      newCell.innerHTML = '&nbsp;'
      if (insertIndex >= row.cells.length) {
        row.appendChild(newCell)
      } else {
        row.insertBefore(newCell, row.cells[insertIndex])
      }
    })
    setHasUnsavedChanges(true)
  }

  const deleteTableColumn = () => {
    const cell = getSelectedCell()
    if (!cell) return
    const table = cell.closest('table')
    if (!table) return

    const cellIndex = cell.cellIndex
    if (table.rows[0]?.cells.length > 1) {
      Array.from(table.rows).forEach(row => {
        if (row.cells[cellIndex]) {
          row.deleteCell(cellIndex)
        }
      })
      setHasUnsavedChanges(true)
    }
  }

  // Page Break function
  const insertPageBreak = () => {
    const pageBreak = document.createElement('div')
    pageBreak.className = 'page-break'
    pageBreak.style.cssText = 'page-break-after: always; border-top: 2px dashed #ccc; margin: 20px 0; position: relative; height: 0;'
    pageBreak.setAttribute('contenteditable', 'false')
    pageBreak.innerHTML = '<span style="position: absolute; top: -10px; left: 50%; transform: translateX(-50%); background: white; padding: 0 10px; font-size: 11px; color: #999;">Page Break</span>'

    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(pageBreak)

      // Move cursor after the page break
      const newRange = document.createRange()
      newRange.setStartAfter(pageBreak)
      newRange.collapse(true)
      selection.removeAllRanges()
      selection.addRange(newRange)
    }
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  // Page Number placeholder function
  const insertPageNumber = (format: 'simple' | 'of_total') => {
    const pageNumSpan = document.createElement('span')
    pageNumSpan.className = 'page-number-placeholder'
    pageNumSpan.setAttribute('contenteditable', 'false')
    pageNumSpan.style.cssText = 'background: #e0e7ff; padding: 2px 8px; border-radius: 4px; font-size: inherit; color: #4f46e5; font-weight: 500;'

    if (format === 'simple') {
      pageNumSpan.setAttribute('data-page-format', 'simple')
      pageNumSpan.innerHTML = '<span class="page-num-preview">1</span>'
      pageNumSpan.title = 'Page number - will show actual page in PDF'
    } else {
      pageNumSpan.setAttribute('data-page-format', 'of_total')
      pageNumSpan.innerHTML = '<span class="page-num-preview">1</span> of <span class="pages-num-preview">1</span>'
      pageNumSpan.title = 'Page X of Y - will show actual values in PDF'
    }

    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(pageNumSpan)

      // Move cursor after
      const newRange = document.createRange()
      newRange.setStartAfter(pageNumSpan)
      newRange.collapse(true)
      selection.removeAllRanges()
      selection.addRange(newRange)
    }
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  // Image functions
  const imageInputRef = useRef<HTMLInputElement>(null)
  const [selectedImage, setSelectedImage] = useState<HTMLImageElement | null>(null)
  const [isResizing, setIsResizing] = useState(false)
  const resizeStartRef = useRef<{ x: number; y: number; width: number; height: number } | null>(null)

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string
      insertImageAtCursor(dataUrl)
    }
    reader.readAsDataURL(file)

    // Reset input so same file can be selected again
    if (imageInputRef.current) {
      imageInputRef.current.value = ''
    }
  }

  const insertImageAtCursor = (src: string) => {
    const img = document.createElement('img')
    img.src = src
    img.style.cssText = 'max-width: 100%; height: auto; cursor: pointer; display: inline-block;'
    img.setAttribute('data-resizable', 'true')

    // Add click handler for selection/resize
    img.onclick = (e) => {
      e.stopPropagation()
      selectImage(img)
    }

    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0) {
      const range = selection.getRangeAt(0)
      range.deleteContents()
      range.insertNode(img)
      range.setStartAfter(img)
      range.collapse(true)
      selection.removeAllRanges()
      selection.addRange(range)
    } else if (editorRef.current) {
      editorRef.current.appendChild(img)
    }
    setHasUnsavedChanges(true)
    editorRef.current?.focus()
  }

  const selectImage = (img: HTMLImageElement) => {
    // Remove selection from other images
    removeImageResizeHandles()
    editorRef.current?.querySelectorAll('img.selected-image').forEach(el => {
      el.classList.remove('selected-image')
      ;(el as HTMLElement).style.outline = 'none'
    })
    // Select this image
    img.classList.add('selected-image')
    img.style.outline = '2px solid #6366f1'
    img.style.position = 'relative'
    setSelectedImage(img)
    addImageResizeHandles(img)
  }

  const addImageResizeHandles = (img: HTMLImageElement) => {
    // Create wrapper for resize handles
    const wrapper = document.createElement('span')
    wrapper.className = 'image-resize-wrapper'
    wrapper.style.cssText = 'position: relative; display: inline-block;'

    // Wrap the image
    img.parentNode?.insertBefore(wrapper, img)
    wrapper.appendChild(img)

    // Create resize handles
    const positions = ['se'] // Bottom-right corner for simplicity
    positions.forEach(pos => {
      const handle = document.createElement('div')
      handle.className = `resize-handle resize-handle-${pos}`
      handle.style.cssText = `
        position: absolute;
        width: 12px;
        height: 12px;
        background: #6366f1;
        border: 2px solid white;
        border-radius: 2px;
        cursor: se-resize;
        bottom: -6px;
        right: -6px;
        z-index: 10;
      `
      handle.onmousedown = (e) => startImageResize(e, img)
      wrapper.appendChild(handle)
    })
  }

  const removeImageResizeHandles = () => {
    editorRef.current?.querySelectorAll('.image-resize-wrapper').forEach(wrapper => {
      const img = wrapper.querySelector('img')
      if (img) {
        wrapper.parentNode?.insertBefore(img, wrapper)
      }
      wrapper.remove()
    })
  }

  const startImageResize = (e: MouseEvent, img: HTMLImageElement) => {
    e.preventDefault()
    e.stopPropagation()
    setIsResizing(true)
    resizeStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      width: img.offsetWidth,
      height: img.offsetHeight
    }

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!resizeStartRef.current) return
      const deltaX = moveEvent.clientX - resizeStartRef.current.x
      const aspectRatio = resizeStartRef.current.height / resizeStartRef.current.width
      const newWidth = Math.max(50, resizeStartRef.current.width + deltaX)
      const newHeight = newWidth * aspectRatio

      img.style.width = `${newWidth}px`
      img.style.height = `${newHeight}px`
      img.style.maxWidth = 'none'
    }

    const handleMouseUp = () => {
      setIsResizing(false)
      resizeStartRef.current = null
      setHasUnsavedChanges(true)
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)
  }

  const resizeSelectedImage = (widthPercent: number) => {
    if (selectedImage) {
      selectedImage.style.width = `${widthPercent}%`
      selectedImage.style.height = 'auto'
      selectedImage.style.maxWidth = '100%'
      setHasUnsavedChanges(true)
    }
  }

  const deleteSelectedImage = () => {
    if (selectedImage) {
      removeImageResizeHandles()
      selectedImage.remove()
      setSelectedImage(null)
      setHasUnsavedChanges(true)
    }
  }

  // Click outside to deselect image
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (isResizing) return
      const target = e.target as HTMLElement
      if (target.classList.contains('resize-handle')) return
      if (selectedImage && !selectedImage.contains(target)) {
        removeImageResizeHandles()
        selectedImage.classList.remove('selected-image')
        selectedImage.style.outline = 'none'
        setSelectedImage(null)
      }
    }
    document.addEventListener('click', handleClickOutside)
    return () => document.removeEventListener('click', handleClickOutside)
  }, [selectedImage, isResizing])

  // Make existing images in editor selectable
  useEffect(() => {
    const editor = editorRef.current
    if (!editor) return

    const handleEditorClick = (e: Event) => {
      const target = e.target as HTMLElement
      if (target.tagName === 'IMG' && target.getAttribute('data-resizable')) {
        e.stopPropagation()
        selectImage(target as HTMLImageElement)
      }
    }
    editor.addEventListener('click', handleEditorClick)
    return () => editor.removeEventListener('click', handleEditorClick)
  }, [])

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
      // Skip if already exists OR if recently inserted (prevents race condition duplicates)
      if (!placeholders.find((p) => p.name === name) && !recentlyInsertedRef.current.has(name)) {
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
      setPlaceholders((prev) => {
        // Double-check to prevent duplicates in case of concurrent updates
        const existingNames = new Set(prev.map(p => p.name))
        const filtered = newPlaceholders.filter(p => !existingNames.has(p.name))
        return filtered.length > 0 ? [...prev, ...filtered] : prev
      })
    }
  }, [placeholders, tableColumns])

  // Handle @ key - show dropdown if we have database columns OR custom placeholders (template or library)
  const hasAvailablePlaceholders = tableColumns.length > 0 ||
                                    customPlaceholderLibrary.length > 0 ||
                                    placeholders.some(p => p.type === 'manual')

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === '@' && hasAvailablePlaceholders) {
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
  }, [hasAvailablePlaceholders])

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

    // Mark as recently inserted to prevent duplicate detection
    recentlyInsertedRef.current.add(columnName)
    setTimeout(() => {
      recentlyInsertedRef.current.delete(columnName)
    }, 1000) // Clear after 1 second

    if (!placeholders.find((p) => p.name === columnName)) {
      const isColumn = tableColumns.some((c) => c.name === columnName)
      // Check if it's an existing custom placeholder in template or library
      const existingCustom = placeholders.find((p) => p.name === columnName && p.type === 'manual')
      const libraryPlaceholder = customPlaceholderLibrary.find((p) => p.name === columnName)

      setPlaceholders((prev) => {
        // Double-check to prevent duplicates
        if (prev.find((p) => p.name === columnName)) return prev
        return [
          ...prev,
          {
            name: columnName,
            type: isColumn ? 'database' : 'manual',
            column: isColumn ? columnName : undefined,
            scope: existingCustom?.scope || libraryPlaceholder?.scope || (isColumn ? undefined : 'global'),
            inputType: existingCustom?.inputType || (libraryPlaceholder?.input_type as any),
          },
        ]
      })
    }
  }, [placeholders, tableColumns, customPlaceholderLibrary])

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

  // Remove letterhead
  const removeLetterhead = () => {
    setLetterhead(prev => ({
      ...prev,
      backgroundImage: null,
      enabled: false,
    }))
    setHasUnsavedChanges(true)
  }

  // Handle letterhead upload for library modal
  const handleLibraryLetterheadUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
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
      setPendingLetterheadImage(base64)
      // Set default name from filename
      const fileName = file.name.replace(/\.[^/.]+$/, '')
      setNewLetterheadName(fileName)
    }
    reader.readAsDataURL(file)
  }

  // Select letterhead from library
  const selectLetterheadFromLibrary = async (letterheadItem: LetterheadSummary) => {
    try {
      // Fetch full letterhead data (with full image)
      const fullLetterhead = await letterService.getLetterhead(letterheadItem.id)
      setLetterhead(prev => ({
        ...prev,
        backgroundImage: fullLetterhead.image_data,
        enabled: true,
      }))
      setHasUnsavedChanges(true)
      setShowLetterheadLibrary(false)
    } catch (error) {
      console.error('Failed to load letterhead:', error)
      alert('Failed to load letterhead')
    }
  }

  // Save letterhead to library and optionally use it
  const saveLetterheadToLibrary = async (useAfterSave: boolean = true) => {
    if (!pendingLetterheadImage || !newLetterheadName.trim()) {
      alert('Please provide an image and name')
      return
    }

    setIsSavingLetterhead(true)
    try {
      const newLetterhead = await letterService.createLetterhead({
        name: newLetterheadName.trim(),
        description: newLetterheadDescription.trim() || undefined,
        image_data: pendingLetterheadImage,
      })

      // Refetch library
      refetchLetterheads()

      if (useAfterSave) {
        // Apply the letterhead
        setLetterhead(prev => ({
          ...prev,
          backgroundImage: newLetterhead.image_data,
          enabled: true,
        }))
        setHasUnsavedChanges(true)
      }

      // Reset modal state
      setPendingLetterheadImage(null)
      setNewLetterheadName('')
      setNewLetterheadDescription('')
      setShowLetterheadLibrary(false)
    } catch (error) {
      console.error('Failed to save letterhead:', error)
      alert('Failed to save letterhead to library')
    } finally {
      setIsSavingLetterhead(false)
    }
  }

  // Use uploaded image without saving to library
  const useLetterheadWithoutSaving = () => {
    if (!pendingLetterheadImage) return

    setLetterhead(prev => ({
      ...prev,
      backgroundImage: pendingLetterheadImage,
      enabled: true,
    }))
    setHasUnsavedChanges(true)

    // Reset modal state
    setPendingLetterheadImage(null)
    setNewLetterheadName('')
    setNewLetterheadDescription('')
    setShowLetterheadLibrary(false)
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
      {/* Editor styles for lists and other elements */}
      <style>{`
        [contenteditable] ul {
          list-style-type: disc;
          padding-left: 2em;
          margin: 0.5em 0;
        }
        [contenteditable] ol {
          list-style-type: decimal;
          padding-left: 2em;
          margin: 0.5em 0;
        }
        [contenteditable] ul ul {
          list-style-type: circle;
        }
        [contenteditable] ul ul ul {
          list-style-type: square;
        }
        [contenteditable] ol ol {
          list-style-type: lower-alpha;
        }
        [contenteditable] ol ol ol {
          list-style-type: lower-roman;
        }
        [contenteditable] li {
          margin: 0.25em 0;
        }
        [contenteditable] .page-break {
          page-break-after: always;
          break-after: page;
        }
        @media print {
          .page-break {
            page-break-after: always;
            break-after: page;
            border: none !important;
          }
          .page-break span {
            display: none !important;
          }
        }
      `}</style>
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

            </div>
          </div>

          {/* Toolbar Row */}
          <div className="flex items-center h-11 px-3 gap-0.5 border-t border-gray-100 bg-gray-50/50 overflow-x-auto scrollbar-hide">
            {/* Undo/Redo */}
            <div className="flex items-center gap-0.5 px-1 flex-shrink-0">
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

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Zoom */}
            <div className="flex items-center gap-1 px-2 bg-white rounded-lg border border-gray-200/80 shadow-sm flex-shrink-0">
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

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Font Family */}
            <select
              value={currentFormat.fontFamily}
              onChange={(e) => execCommand('fontName', e.target.value)}
              className="h-8 px-3 text-sm border border-gray-200/80 rounded-lg hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm min-w-[130px] font-medium text-gray-700 flex-shrink-0"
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
              className="h-8 px-2 text-sm border border-gray-200/80 rounded-lg hover:border-gray-300 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white shadow-sm w-16 font-medium text-gray-700 flex-shrink-0"
            >
              {FONT_SIZES.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Text Formatting */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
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
              <button
                onClick={() => execCommand('superscript')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Superscript"
              >
                <Superscript className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('subscript')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Subscript"
              >
                <Subscript className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Text & Background Color */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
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
              <button
                onClick={() => execCommand('removeFormat')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Clear formatting"
              >
                <RemoveFormatting className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Alignment */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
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

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Lists */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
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

            {/* Indent */}
            <div className="flex items-center gap-0.5 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
              <button
                onClick={() => execCommand('outdent')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Decrease indent"
              >
                <Outdent className="w-4 h-4" />
              </button>
              <button
                onClick={() => execCommand('indent')}
                className="p-2 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                title="Increase indent"
              >
                <Indent className="w-4 h-4" />
              </button>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Line Spacing & Text Spacing */}
            <div className="flex items-center gap-1 bg-white rounded-lg border border-gray-200/80 shadow-sm p-0.5 flex-shrink-0">
              {/* Line Spacing Dropdown */}
              <div className="relative group">
                <button
                  className="flex items-center gap-1 px-2 py-1.5 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                  title="Line spacing"
                >
                  <MoveVertical className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3" />
                </button>
                <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[120px] z-[9999] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                  <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Line Spacing</div>
                  {[
                    { label: 'Single', value: '1' },
                    { label: '1.15', value: '1.15' },
                    { label: '1.5', value: '1.5' },
                    { label: 'Double', value: '2' },
                    { label: '2.5', value: '2.5' },
                    { label: '3', value: '3' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => {
                        const selection = window.getSelection()
                        if (selection && selection.rangeCount > 0) {
                          const range = selection.getRangeAt(0)
                          const container = range.commonAncestorContainer
                          const element = container.nodeType === 3 ? container.parentElement : container as HTMLElement
                          if (element) {
                            const block = element.closest('p, div, li, h1, h2, h3, h4, h5, h6') as HTMLElement
                            if (block) {
                              block.style.lineHeight = opt.value
                            }
                          }
                        }
                        setHasUnsavedChanges(true)
                      }}
                      className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Text Spacing (Letter Spacing) Dropdown */}
              <div className="relative group">
                <button
                  className="flex items-center gap-1 px-2 py-1.5 hover:bg-gray-50 rounded-md transition-colors text-gray-600"
                  title="Text spacing (letter spacing)"
                >
                  <Space className="w-4 h-4" />
                  <ChevronDown className="w-3 h-3" />
                </button>
                <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[130px] z-[9999] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                  <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Letter Spacing</div>
                  {[
                    { label: 'Normal', value: 'normal' },
                    { label: 'Tight (-0.5px)', value: '-0.5px' },
                    { label: 'Wide (1px)', value: '1px' },
                    { label: 'Wider (2px)', value: '2px' },
                    { label: 'Widest (3px)', value: '3px' },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      onClick={() => {
                        const selection = window.getSelection()
                        if (selection && selection.rangeCount > 0) {
                          const range = selection.getRangeAt(0)
                          if (!range.collapsed) {
                            const span = document.createElement('span')
                            span.style.letterSpacing = opt.value
                            range.surroundContents(span)
                          } else {
                            const container = range.commonAncestorContainer
                            const element = container.nodeType === 3 ? container.parentElement : container as HTMLElement
                            if (element) {
                              element.style.letterSpacing = opt.value
                            }
                          }
                        }
                        setHasUnsavedChanges(true)
                      }}
                      className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

            {/* Table Menu */}
            <div className="relative group flex-shrink-0">
              <button
                className="flex items-center gap-1 px-2 py-1.5 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-600 bg-white border border-gray-200/80 shadow-sm"
                title="Table options"
              >
                <Grid3X3 className="w-4 h-4" />
                <ChevronDown className="w-3 h-3" />
              </button>
              <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[180px] z-[9999] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Insert Table</div>
                <div className="px-2 py-2 grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map(rows => (
                    [1, 2, 3, 4, 5].map(cols => (
                      <button
                        key={`${rows}-${cols}`}
                        onClick={() => insertTable(rows, cols)}
                        className="w-6 h-6 border border-gray-300 hover:bg-indigo-100 hover:border-indigo-400 rounded transition-colors"
                        title={`${rows} × ${cols} table`}
                      />
                    ))
                  ))}
                </div>
                <div className="border-t border-gray-100 mt-1 pt-1">
                  <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Rows</div>
                  <button
                    onClick={() => addTableRow('above')}
                    className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <Rows3 className="w-4 h-4" />
                    Insert row above
                  </button>
                  <button
                    onClick={() => addTableRow('below')}
                    className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <Rows3 className="w-4 h-4" />
                    Insert row below
                  </button>
                  <button
                    onClick={deleteTableRow}
                    className="w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete row
                  </button>
                </div>
                <div className="border-t border-gray-100 mt-1 pt-1">
                  <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Columns</div>
                  <button
                    onClick={() => addTableColumn('left')}
                    className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <Columns3 className="w-4 h-4" />
                    Insert column left
                  </button>
                  <button
                    onClick={() => addTableColumn('right')}
                    className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                  >
                    <Columns3 className="w-4 h-4" />
                    Insert column right
                  </button>
                  <button
                    onClick={deleteTableColumn}
                    className="w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete column
                  </button>
                </div>
                <div className="border-t border-gray-100 mt-1 pt-1">
                  <button
                    onClick={deleteTable}
                    className="w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete table
                  </button>
                </div>
              </div>
            </div>

            {/* Image Insert & Resize */}
            <div className="relative group">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
              />
              <button
                className="flex items-center gap-1 px-2 py-1.5 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-600 bg-white border border-gray-200/80 shadow-sm"
                title="Insert image"
              >
                <ImageIcon className="w-4 h-4" />
                <ChevronDown className="w-3 h-3" />
              </button>
              <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[160px] z-[9999] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Insert</div>
                <button
                  onClick={() => imageInputRef.current?.click()}
                  className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  Upload from computer
                </button>
                {selectedImage && (
                  <>
                    <div className="border-t border-gray-100 mt-1 pt-1">
                      <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Resize Image</div>
                      {[
                        { label: '25%', value: 25 },
                        { label: '50%', value: 50 },
                        { label: '75%', value: 75 },
                        { label: '100%', value: 100 },
                      ].map((opt) => (
                        <button
                          key={opt.value}
                          onClick={() => resizeSelectedImage(opt.value)}
                          className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          {opt.label} width
                        </button>
                      ))}
                    </div>
                    <div className="border-t border-gray-100 mt-1 pt-1">
                      <button
                        onClick={deleteSelectedImage}
                        className="w-full px-3 py-1.5 text-left text-sm text-red-600 hover:bg-red-50 transition-colors flex items-center gap-2"
                      >
                        <Trash2 className="w-4 h-4" />
                        Delete image
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Page Break */}
            <button
              onClick={insertPageBreak}
              className="p-2 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-600 bg-white border border-gray-200/80 shadow-sm"
              title="Insert page break"
            >
              <SeparatorHorizontal className="w-4 h-4" />
            </button>

            {/* Page Number */}
            <div className="relative group">
              <button
                className="flex items-center gap-1 px-2 py-1.5 hover:bg-white hover:shadow-sm rounded-lg transition-all duration-200 text-gray-600 bg-white border border-gray-200/80 shadow-sm"
                title="Insert page number"
              >
                <Hash className="w-4 h-4" />
                <ChevronDown className="w-3 h-3" />
              </button>
              <div className="absolute top-full left-0 mt-1 bg-white rounded-lg shadow-xl border border-gray-100 py-1 min-w-[160px] z-[9999] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                <div className="px-3 py-1 text-xs font-medium text-gray-400 uppercase">Page Number</div>
                <button
                  onClick={() => insertPageNumber('simple')}
                  className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Page number only
                  <span className="block text-xs text-gray-400">e.g., 1, 2, 3...</span>
                </button>
                <button
                  onClick={() => insertPageNumber('of_total')}
                  className="w-full px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Page X of Y
                  <span className="block text-xs text-gray-400">e.g., 1 of 5</span>
                </button>
              </div>
            </div>

            <div className="w-px h-6 bg-gray-200 mx-1 flex-shrink-0" />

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

        {/* Main Content Area - Two Panel Layout */}
        <div className="flex-1 flex overflow-hidden">
          {/* LEFT PANEL - Data Source & Fields */}
          {showLeftPanel && (
            <div className="w-72 bg-white border-r border-gray-200 flex flex-col overflow-hidden">
              {/* Panel Header */}
              <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-indigo-50 to-blue-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="w-4 h-4 text-indigo-600" />
                    <span className="text-sm font-semibold text-gray-900">Data Source</span>
                  </div>
                  <button
                    onClick={() => setShowLeftPanel(false)}
                    className="p-1 hover:bg-white/80 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {/* Source Type Toggle */}
                <div className="flex rounded-lg border border-gray-200 p-0.5 bg-gray-50">
                  <button
                    onClick={() => {
                      setDataSourceType('table')
                      setTableColumns([])
                      setHasUnsavedChanges(true)
                    }}
                    className={clsx(
                      'flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all',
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
                      'flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-md transition-all',
                      dataSourceType === 'visualization'
                        ? 'bg-white text-indigo-600 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    )}
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    Query
                  </button>
                </div>

                {/* Selection Dropdown */}
                {dataSourceType === 'table' ? (
                  <select
                    value={databaseId || ''}
                    onChange={(e) => {
                      const newDbId = e.target.value ? Number(e.target.value) : null
                      setDatabaseId(newDbId)
                      setTableColumns([])
                      setHasUnsavedChanges(true)
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
                  >
                    <option value="">Select database...</option>
                    {databases.map((db: MetabaseDatabase) => (
                      <option key={db.id} value={db.id}>{db.name}</option>
                    ))}
                  </select>
                ) : (
                  <select
                    value={visualizationId || ''}
                    onChange={(e) => {
                      const newVizId = e.target.value ? Number(e.target.value) : null
                      setVisualizationId(newVizId)
                      setTableColumns([])
                      setHasUnsavedChanges(true)
                    }}
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
                  >
                    <option value="">Select visualization...</option>
                    {visualizations.map((viz: Visualization) => (
                      <option key={viz.id} value={viz.id}>{viz.name}</option>
                    ))}
                  </select>
                )}

                {/* Connection Status */}
                {((dataSourceType === 'table' && databaseId && databaseMetadata) ||
                  (dataSourceType === 'visualization' && visualizationId && visualizationColumnsData)) && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-emerald-50 rounded-lg border border-emerald-200">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span className="text-xs font-medium text-emerald-700">
                      {dataSourceType === 'table'
                        ? `${totalColumnCount.toLocaleString()} fields`
                        : `${visualizationColumnsData?.columns.length} fields`}
                    </span>
                  </div>
                )}

                {isLoadingVizColumns && (
                  <div className="flex items-center gap-2 px-3 py-2 bg-blue-50 rounded-lg border border-blue-200">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                    <span className="text-xs text-blue-600">Loading...</span>
                  </div>
                )}

                {/* Fields Section */}
                {(totalColumnCount > 0 || tableColumns.length > 0) && (
                  <>
                    <div className="border-t border-gray-100 pt-3">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Fields</span>
                        <span className="text-xs text-gray-400">
                          {dataSourceType === 'visualization' ? tableColumns.length : totalColumnCount.toLocaleString()}
                        </span>
                      </div>

                      {/* Search */}
                      <div className="relative">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                        <input
                          type="text"
                          value={columnSearch}
                          onChange={(e) => setColumnSearch(e.target.value)}
                          placeholder="Search fields..."
                          className="w-full pl-8 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-400 bg-white"
                        />
                      </div>
                    </div>

                    {/* Large DB prompt */}
                    {isLargeDatabase && dataSourceType === 'table' && columnSearch.length < 2 && (
                      <div className="text-center py-6">
                        <Search className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="text-xs text-gray-500">Type to search fields</p>
                      </div>
                    )}

                    {/* Column list */}
                    {filteredColumns.length > 0 && (
                      <div className="space-y-1">
                        {filteredColumns.slice(0, 50).map((col) => (
                          <button
                            key={`${col.table_name}-${col.name}`}
                            onClick={() => handleInsertFromSidePanel(col.name)}
                            className="w-full flex items-center gap-2 px-2.5 py-2 text-left hover:bg-indigo-50 rounded-lg group transition-colors"
                          >
                            <Hash className="w-3.5 h-3.5 text-gray-400 group-hover:text-indigo-500" />
                            <div className="flex-1 min-w-0">
                              <span className="text-sm text-gray-700 group-hover:text-indigo-600 truncate block">
                                {col.display_name || col.name}
                              </span>
                              {col.table_name && (
                                <span className="text-xs text-gray-400 truncate block">{col.table_name}</span>
                              )}
                            </div>
                            <Plus className="w-3.5 h-3.5 text-gray-300 group-hover:text-indigo-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                          </button>
                        ))}
                        {hasMoreResults && (
                          <p className="text-xs text-amber-600 text-center py-2">Refine search for more</p>
                        )}
                      </div>
                    )}

                    {columnSearch.length >= 2 && filteredColumns.length === 0 && (
                      <p className="text-xs text-gray-400 text-center py-4">No fields found</p>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Document Canvas */}
          <div className="flex-1 overflow-auto bg-gradient-to-br from-slate-100 via-gray-100 to-slate-200 flex justify-center py-8 px-4 relative">
            {/* Toggle Buttons */}
            {!showLeftPanel && (
              <button
                onClick={() => setShowLeftPanel(true)}
                className="absolute left-4 top-4 p-2 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow z-10"
                title="Show Data Panel"
              >
                <Database className="w-4 h-4 text-gray-600" />
              </button>
            )}
            {!showRightPanel && (
              <button
                onClick={() => setShowRightPanel(true)}
                className="absolute right-4 top-4 p-2 bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow z-10"
                title="Show Settings Panel"
              >
                <Settings2 className="w-4 h-4 text-gray-600" />
              </button>
            )}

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
                    style={{ opacity: letterhead.opacity / 100 }}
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
                    fontSize: `${editorFontSize * (zoom / 100)}px`,
                    lineHeight: 1.75,
                    minHeight: `${pageDimensions.height * (zoom / 100)}px`,
                  }}
                />
              </div>
            </DroppableEditor>
          </div>

          {/* RIGHT PANEL - Placeholders & Settings */}
          {showRightPanel && (
            <div className="w-72 bg-white border-l border-gray-200 flex flex-col overflow-hidden">
              {/* Panel Header */}
              <div className="px-4 py-3 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-purple-50">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-violet-600" />
                    <span className="text-sm font-semibold text-gray-900">Settings</span>
                  </div>
                  <button
                    onClick={() => setShowRightPanel(false)}
                    className="p-1 hover:bg-white/80 rounded-lg transition-colors"
                  >
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                {/* Placeholders Section */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Placeholders</span>
                    {placeholders.length > 0 && (
                      <span className="text-xs px-1.5 py-0.5 bg-violet-100 text-violet-600 rounded-full">
                        {placeholders.length}
                      </span>
                    )}
                  </div>

                  {/* Add Manual Button */}
                  <button
                    onClick={() => setShowAddManualModal(true)}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg text-xs font-medium text-gray-500 hover:border-violet-400 hover:text-violet-600 hover:bg-violet-50/50 transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Manual Field
                  </button>

                  {/* Placeholder List */}
                  {placeholders.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {placeholders.filter(p => p.name && p.name.trim()).map((placeholder) => {
                        const isManual = placeholder.type === 'manual'
                        const isGlobal = placeholder.scope === 'global' || !placeholder.scope
                        return (
                          <div
                            key={placeholder.name}
                            className={clsx(
                              'px-2.5 py-2 rounded-lg border',
                              isManual ? 'bg-violet-50/50 border-violet-200' : 'bg-emerald-50/50 border-emerald-200'
                            )}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isManual ? (
                                  <Pencil className="w-3 h-3 text-violet-500 flex-shrink-0" />
                                ) : (
                                  <Database className="w-3 h-3 text-emerald-500 flex-shrink-0" />
                                )}
                                <code className="text-xs font-medium text-gray-700 truncate">
                                  {placeholder.name}
                                </code>
                              </div>
                              <button
                                onClick={() => removePlaceholder(placeholder.name)}
                                className="p-0.5 hover:bg-red-100 rounded transition-colors"
                              >
                                <X className="w-3 h-3 text-gray-400 hover:text-red-500" />
                              </button>
                            </div>
                            {isManual && (
                              <div className="flex gap-1 mt-1.5">
                                <button
                                  onClick={() => updatePlaceholder(placeholder.name, { scope: 'global' })}
                                  className={clsx(
                                    'flex-1 text-xs py-1 rounded transition-all',
                                    isGlobal ? 'bg-amber-100 text-amber-700' : 'bg-white text-gray-400 hover:bg-amber-50'
                                  )}
                                >
                                  Global
                                </button>
                                <button
                                  onClick={() => updatePlaceholder(placeholder.name, { scope: 'per_employee' })}
                                  className={clsx(
                                    'flex-1 text-xs py-1 rounded transition-all',
                                    !isGlobal ? 'bg-indigo-100 text-indigo-700' : 'bg-white text-gray-400 hover:bg-indigo-50'
                                  )}
                                >
                                  Per Row
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {placeholders.length === 0 && (
                    <p className="text-xs text-gray-400 text-center py-3">
                      Type @{'{field}'} in editor to add
                    </p>
                  )}
                </div>

                {/* Divider */}
                <div className="border-t border-gray-100" />

                {/* Placeholder Library Section */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide flex items-center gap-1.5">
                      <Library className="w-3.5 h-3.5" />
                      Placeholder Library
                    </span>
                    {customPlaceholderLibrary.length > 0 && (
                      <span className="text-xs px-1.5 py-0.5 bg-amber-100 text-amber-600 rounded-full">
                        {customPlaceholderLibrary.length}
                      </span>
                    )}
                  </div>

                  {customPlaceholderLibrary.length > 0 ? (
                    <div className="space-y-1.5">
                      {customPlaceholderLibrary.map((placeholder) => {
                        const isInTemplate = placeholders.some(p => p.name === placeholder.name)
                        return (
                          <div
                            key={placeholder.id}
                            className={clsx(
                              'px-2.5 py-2 rounded-lg border transition-all',
                              isInTemplate
                                ? 'bg-violet-50/50 border-violet-200'
                                : 'bg-amber-50/50 border-amber-200 hover:bg-amber-100/50'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <Sparkles className="w-3 h-3 text-amber-500 flex-shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <code className="text-xs font-medium text-gray-700 truncate block">
                                    {placeholder.name}
                                  </code>
                                  <span className="text-[10px] text-gray-400">
                                    {placeholder.scope === 'per_employee' ? 'Per Record' : 'Global'}
                                  </span>
                                </div>
                              </div>
                              <div className="flex items-center gap-1">
                                {isInTemplate ? (
                                  <span className="px-1.5 py-0.5 bg-violet-100 text-violet-600 text-[10px] font-medium rounded">
                                    In use
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => {
                                      // Insert from library into editor
                                      insertPlaceholderInternal(placeholder.name, true)
                                    }}
                                    className="p-1 hover:bg-amber-200 rounded transition-colors"
                                    title="Insert into template"
                                  >
                                    <Plus className="w-3 h-3 text-amber-600" />
                                  </button>
                                )}
                                <button
                                  onClick={() => {
                                    if (window.confirm(`Delete "${placeholder.name}" from library?\n\nThis will not affect templates already using it.`)) {
                                      deleteCustomPlaceholderMutation.mutate(placeholder.id)
                                    }
                                  }}
                                  className="p-1 hover:bg-red-100 rounded transition-colors"
                                  title="Delete from library"
                                >
                                  <Trash2 className="w-3 h-3 text-gray-400 hover:text-red-500" />
                                </button>
                              </div>
                            </div>
                            {placeholder.description && (
                              <p className="text-[10px] text-gray-400 mt-1 line-clamp-2">
                                {placeholder.description}
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="px-3 py-4 text-center bg-amber-50/30 border border-dashed border-amber-200 rounded-lg">
                      <Library className="w-5 h-5 text-amber-400 mx-auto mb-1.5" />
                      <p className="text-xs text-gray-500">No saved placeholders</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        Add custom fields to save them for reuse
                      </p>
                    </div>
                  )}
                </div>

                {/* Divider */}
                <div className="border-t border-gray-100" />

                {/* Page Settings */}
                <div>
                  <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide block mb-2">Page</span>

                  {/* Page Size */}
                  <div className="space-y-1.5">
                    {Object.entries(PAGE_SIZES).map(([key, value]) => (
                      <label
                        key={key}
                        className={clsx(
                          'flex items-center gap-2 px-2.5 py-2 rounded-lg border cursor-pointer transition-all',
                          pageSize === key
                            ? 'border-indigo-300 bg-indigo-50'
                            : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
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
                          className="w-3.5 h-3.5 text-indigo-600"
                        />
                        <span className="text-xs font-medium text-gray-700">{value.label}</span>
                        <span className="text-xs text-gray-400">{value.desc}</span>
                      </label>
                    ))}
                  </div>

                  {/* Orientation */}
                  <div className="flex gap-1.5 mt-3">
                    <button
                      onClick={() => { setPageOrientation('portrait'); setHasUnsavedChanges(true) }}
                      className={clsx(
                        'flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border transition-all',
                        pageOrientation === 'portrait'
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                          : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                      )}
                    >
                      <div className="w-3 h-4 border-2 border-current rounded-sm" />
                      Portrait
                    </button>
                    <button
                      onClick={() => { setPageOrientation('landscape'); setHasUnsavedChanges(true) }}
                      className={clsx(
                        'flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg border transition-all',
                        pageOrientation === 'landscape'
                          ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                          : 'border-gray-200 text-gray-500 hover:bg-gray-50'
                      )}
                    >
                      <div className="w-4 h-3 border-2 border-current rounded-sm" />
                      Landscape
                    </button>
                  </div>
                </div>

                {/* Divider */}
                <div className="border-t border-gray-100" />

                {/* Margins */}
                <div>
                  <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide block mb-2">Margins (px)</span>
                  <div className="grid grid-cols-2 gap-2">
                    {['top', 'right', 'bottom', 'left'].map((side) => (
                      <div key={side}>
                        <label className="text-xs text-gray-400 capitalize">{side}</label>
                        <input
                          type="number"
                          value={pageMargins[side as keyof typeof pageMargins]}
                          onChange={(e) => {
                            setPageMargins({ ...pageMargins, [side]: Number(e.target.value) })
                            setHasUnsavedChanges(true)
                          }}
                          className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded-lg focus:ring-1 focus:ring-indigo-500 bg-white"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Divider */}
                <div className="border-t border-gray-100" />

                {/* Letterhead */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-700 uppercase tracking-wide">Letterhead</span>
                    <button
                      onClick={() => {
                        setLetterheadLibraryTab('library')
                        setShowLetterheadLibrary(true)
                      }}
                      className="text-xs text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
                    >
                      <Library className="w-3 h-3" />
                      Library
                    </button>
                  </div>
                  {letterhead.backgroundImage ? (
                    <div className="space-y-2">
                      <div className="relative group">
                        <img
                          src={letterhead.backgroundImage}
                          alt="Letterhead"
                          className="w-full h-24 object-contain rounded-lg border border-gray-200 bg-gray-50"
                          onError={(e) => {
                            console.error('Failed to load letterhead image:', letterhead.backgroundImage?.substring(0, 100))
                            e.currentTarget.style.display = 'none'
                          }}
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                          <button
                            onClick={() => {
                              setLetterheadLibraryTab('library')
                              setShowLetterheadLibrary(true)
                            }}
                            className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
                            title="Change letterhead"
                          >
                            <FolderOpen className="w-4 h-4 text-white" />
                          </button>
                          <button
                            onClick={removeLetterhead}
                            className="p-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors"
                            title="Remove letterhead"
                          >
                            <Trash2 className="w-4 h-4 text-white" />
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-gray-500">Enabled</span>
                        <button
                          onClick={() => {
                            setLetterhead(prev => ({ ...prev, enabled: !prev.enabled }))
                            setHasUnsavedChanges(true)
                          }}
                          className={clsx(
                            'relative w-9 h-5 rounded-full transition-colors',
                            letterhead.enabled ? 'bg-indigo-500' : 'bg-gray-300'
                          )}
                        >
                          <span className={clsx(
                            'absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform',
                            letterhead.enabled ? 'translate-x-4' : 'translate-x-0.5'
                          )} />
                        </button>
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                          <span>Opacity</span>
                          <span>{letterhead.opacity}%</span>
                        </div>
                        <input
                          type="range"
                          value={letterhead.opacity}
                          onChange={(e) => {
                            setLetterhead(prev => ({ ...prev, opacity: Number(e.target.value) }))
                            setHasUnsavedChanges(true)
                          }}
                          min={10}
                          max={100}
                          className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                      </div>
                      <div>
                        <div className="flex justify-between text-xs text-gray-500 mb-1">
                          <span>Top Offset</span>
                          <span>{letterhead.contentTopOffset}px</span>
                        </div>
                        <input
                          type="range"
                          value={letterhead.contentTopOffset}
                          onChange={(e) => {
                            setLetterhead(prev => ({ ...prev, contentTopOffset: Number(e.target.value) }))
                            setHasUnsavedChanges(true)
                          }}
                          min={0}
                          max={300}
                          className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        onClick={() => {
                          setLetterheadLibraryTab('library')
                          setShowLetterheadLibrary(true)
                        }}
                        className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-gray-300 rounded-lg text-xs text-gray-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/50 transition-all"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Select from Library
                      </button>
                      <button
                        onClick={() => {
                          setLetterheadLibraryTab('upload')
                          setShowLetterheadLibrary(true)
                        }}
                        className="w-full flex items-center justify-center gap-2 py-3 border border-dashed border-gray-300 rounded-lg text-xs text-gray-500 hover:border-indigo-400 hover:text-indigo-600 hover:bg-indigo-50/50 transition-all"
                      >
                        <Upload className="w-4 h-4" />
                        Upload New
                      </button>
                    </div>
                  )}
                </div>

                {/* Divider */}
                <div className="border-t border-gray-100" />

                {/* Zoom */}
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-semibold text-gray-700 uppercase tracking-wide">Zoom</span>
                    <span className="text-indigo-600 font-medium">{zoom}%</span>
                  </div>
                  <input
                    type="range"
                    min="50"
                    max="200"
                    value={zoom}
                    onChange={(e) => setZoom(Number(e.target.value))}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Placeholder Dropdown */}
        {showPlaceholderDropdown && (tableColumns.length > 0 || customPlaceholderLibrary.length > 0 || placeholders.filter(p => p.type === 'manual').length > 0) && (
          <PlaceholderDropdown
            columns={tableColumns}
            customPlaceholders={placeholders.filter(p => p.type === 'manual')}
            libraryPlaceholders={customPlaceholderLibrary}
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
                  onClick={async () => {
                    if (!newManualPlaceholder.name.trim()) return
                    // Check if placeholder already exists in current template
                    if (placeholders.find(p => p.name === newManualPlaceholder.name)) {
                      alert('A placeholder with this name already exists in this template')
                      return
                    }
                    // Check if it exists in the library - if not, save it
                    const existsInLibrary = customPlaceholderLibrary.find(
                      p => p.name === newManualPlaceholder.name
                    )
                    if (!existsInLibrary) {
                      try {
                        // Save to library for reuse across templates
                        await letterService.createCustomPlaceholder({
                          name: newManualPlaceholder.name,
                          scope: newManualPlaceholder.scope,
                          input_type: newManualPlaceholder.inputType,
                        })
                        // Refresh the library
                        refetchCustomPlaceholders()
                      } catch (error: any) {
                        // If it's a duplicate error from another template, just continue
                        if (!error.response?.data?.detail?.includes('already exists')) {
                          console.error('Failed to save custom placeholder to library:', error)
                        }
                      }
                    }
                    // Add placeholder to this template (use callback to ensure latest state)
                    setPlaceholders((prev) => {
                      // Check if already exists
                      if (prev.find(p => p.name === newManualPlaceholder.name)) {
                        return prev
                      }
                      return [
                        ...prev,
                        {
                          name: newManualPlaceholder.name,
                          type: 'manual' as const,
                          scope: newManualPlaceholder.scope,
                          inputType: newManualPlaceholder.inputType,
                        }
                      ]
                    })
                    // Insert into editor (this will also try to add to placeholders, but will skip if exists)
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

        {/* Letterhead Library Modal */}
        {showLetterheadLibrary && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 overflow-hidden max-h-[85vh] flex flex-col">
              {/* Header */}
              <div className="px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-emerald-50 to-teal-50 flex-shrink-0">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center">
                      <Library className="w-5 h-5 text-emerald-600" />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Letterhead Library</h3>
                      <p className="text-xs text-gray-500">Select from saved letterheads or upload new</p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowLetterheadLibrary(false)
                      setPendingLetterheadImage(null)
                      setNewLetterheadName('')
                      setNewLetterheadDescription('')
                    }}
                    className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <X className="w-5 h-5 text-gray-400" />
                  </button>
                </div>
              </div>

              {/* Tab Navigation */}
              <div className="px-6 pt-4 flex-shrink-0">
                <div className="flex gap-1 p-1 bg-gray-100 rounded-xl">
                  <button
                    onClick={() => setLetterheadLibraryTab('library')}
                    className={clsx(
                      'flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all',
                      letterheadLibraryTab === 'library'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    )}
                  >
                    <FolderOpen className="w-4 h-4" />
                    Library ({letterheadLibrary.length})
                  </button>
                  <button
                    onClick={() => setLetterheadLibraryTab('upload')}
                    className={clsx(
                      'flex-1 flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium rounded-lg transition-all',
                      letterheadLibraryTab === 'upload'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    )}
                  >
                    <Upload className="w-4 h-4" />
                    Upload New
                  </button>
                </div>
              </div>

              {/* Tab Content */}
              <div className="flex-1 overflow-y-auto p-6">
                {letterheadLibraryTab === 'library' ? (
                  <div>
                    {isLoadingLetterheads ? (
                      <div className="flex items-center justify-center py-12">
                        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                      </div>
                    ) : letterheadLibrary.length === 0 ? (
                      <div className="text-center py-12">
                        <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                          <ImageIcon className="w-8 h-8 text-gray-400" />
                        </div>
                        <p className="text-gray-500 text-sm mb-4">No letterheads saved yet</p>
                        <button
                          onClick={() => setLetterheadLibraryTab('upload')}
                          className="text-sm text-emerald-600 hover:text-emerald-700 font-medium"
                        >
                          Upload your first letterhead
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {letterheadLibrary.map((item) => (
                          <button
                            key={item.id}
                            onClick={() => selectLetterheadFromLibrary(item)}
                            className="group relative bg-gray-50 rounded-xl border-2 border-gray-200 hover:border-emerald-400 hover:bg-emerald-50/30 transition-all overflow-hidden"
                          >
                            <div className="aspect-[3/2] flex items-center justify-center p-2">
                              {item.thumbnail_data ? (
                                <img
                                  src={item.thumbnail_data}
                                  alt={item.name}
                                  className="max-w-full max-h-full object-contain"
                                />
                              ) : (
                                <div className="w-12 h-12 bg-gray-200 rounded-lg flex items-center justify-center">
                                  <ImageIcon className="w-6 h-6 text-gray-400" />
                                </div>
                              )}
                            </div>
                            <div className="px-3 py-2 border-t border-gray-100 bg-white">
                              <p className="text-xs font-medium text-gray-700 truncate">{item.name}</p>
                              {item.is_default && (
                                <span className="text-[10px] text-emerald-600 font-medium">Default</span>
                              )}
                            </div>
                            <div className="absolute inset-0 bg-emerald-500/0 group-hover:bg-emerald-500/10 transition-colors flex items-center justify-center">
                              <span className="opacity-0 group-hover:opacity-100 text-sm font-medium text-emerald-700 bg-white/90 px-3 py-1.5 rounded-lg shadow-lg transition-opacity">
                                Select
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-5">
                    {/* Upload Area */}
                    {!pendingLetterheadImage ? (
                      <label className="block cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLibraryLetterheadUpload}
                          className="hidden"
                        />
                        <div className="border-2 border-dashed border-gray-300 rounded-xl p-8 text-center hover:border-emerald-400 hover:bg-emerald-50/30 transition-all">
                          <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                            <Upload className="w-8 h-8 text-gray-400" />
                          </div>
                          <p className="text-gray-600 font-medium mb-1">Drop image here or click to upload</p>
                          <p className="text-gray-400 text-sm">PNG, JPG up to 10MB</p>
                        </div>
                      </label>
                    ) : (
                      <div className="space-y-4">
                        {/* Preview */}
                        <div className="relative">
                          <img
                            src={pendingLetterheadImage}
                            alt="Preview"
                            className="w-full h-40 object-contain bg-gray-50 rounded-xl border border-gray-200"
                          />
                          <button
                            onClick={() => setPendingLetterheadImage(null)}
                            className="absolute top-2 right-2 p-1.5 bg-white/90 hover:bg-white rounded-lg shadow-sm"
                          >
                            <X className="w-4 h-4 text-gray-500" />
                          </button>
                        </div>

                        {/* Name & Description */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Name <span className="text-red-400">*</span>
                          </label>
                          <input
                            type="text"
                            value={newLetterheadName}
                            onChange={(e) => setNewLetterheadName(e.target.value)}
                            placeholder="e.g., Company Official Letterhead"
                            className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-1.5">
                            Description <span className="text-gray-400 font-normal">(optional)</span>
                          </label>
                          <input
                            type="text"
                            value={newLetterheadDescription}
                            onChange={(e) => setNewLetterheadDescription(e.target.value)}
                            placeholder="e.g., For formal communications"
                            className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
                          />
                        </div>

                        {/* Save Options */}
                        <div className="flex items-center gap-2 p-3 bg-emerald-50 rounded-xl">
                          <input
                            type="checkbox"
                            id="saveToLibrary"
                            checked={uploadToLibrary}
                            onChange={(e) => setUploadToLibrary(e.target.checked)}
                            className="w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <label htmlFor="saveToLibrary" className="text-sm text-gray-700">
                            Save to library for future use
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Footer - only show on upload tab with pending image */}
              {letterheadLibraryTab === 'upload' && pendingLetterheadImage && (
                <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex justify-end gap-3 flex-shrink-0">
                  <button
                    onClick={() => {
                      setPendingLetterheadImage(null)
                      setNewLetterheadName('')
                      setNewLetterheadDescription('')
                    }}
                    className="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
                  >
                    Cancel
                  </button>
                  {uploadToLibrary ? (
                    <button
                      onClick={() => saveLetterheadToLibrary(true)}
                      disabled={!newLetterheadName.trim() || isSavingLetterhead}
                      className={clsx(
                        'px-5 py-2 text-sm font-semibold rounded-lg transition-all flex items-center gap-2',
                        newLetterheadName.trim() && !isSavingLetterhead
                          ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-200'
                          : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                      )}
                    >
                      {isSavingLetterhead ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Check className="w-4 h-4" />
                      )}
                      Save & Use
                    </button>
                  ) : (
                    <button
                      onClick={useLetterheadWithoutSaving}
                      className="px-5 py-2 text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 shadow-lg shadow-emerald-200 transition-all flex items-center gap-2"
                    >
                      <Check className="w-4 h-4" />
                      Use Letterhead
                    </button>
                  )}
                </div>
              )}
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

// Placeholder Dropdown
const PlaceholderDropdown = memo(function PlaceholderDropdown({
  columns,
  customPlaceholders = [],
  libraryPlaceholders = [],
  position,
  search,
  onSearchChange,
  onSelect,
  onClose,
}: {
  columns: TableColumn[]
  customPlaceholders?: LetterPlaceholder[]
  libraryPlaceholders?: CustomPlaceholder[]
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

  const { filtered, groupedColumns, filteredCustom, filteredLibrary, hasMore } = useMemo(() => {
    const searchLower = search.toLowerCase()

    // Filter custom placeholders from current template
    const filteredCustomPlaceholders = search
      ? customPlaceholders.filter(p =>
          p.name.toLowerCase().includes(searchLower) ||
          p.name.replace(/_/g, ' ').toLowerCase().includes(searchLower)
        )
      : customPlaceholders

    // Filter library placeholders (exclude ones already in current template)
    const templatePlaceholderNames = new Set(customPlaceholders.map(p => p.name))
    const availableLibraryPlaceholders = libraryPlaceholders.filter(
      p => !templatePlaceholderNames.has(p.name)
    )
    const filteredLibraryPlaceholders = search
      ? availableLibraryPlaceholders.filter(p =>
          p.name.toLowerCase().includes(searchLower) ||
          p.display_name.toLowerCase().includes(searchLower)
        )
      : availableLibraryPlaceholders

    if (isLargeDataset && search.length < 2) {
      return { filtered: [], groupedColumns: {}, filteredCustom: filteredCustomPlaceholders, filteredLibrary: filteredLibraryPlaceholders, hasMore: false }
    }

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

    return { filtered: filteredCols, groupedColumns: grouped, filteredCustom: filteredCustomPlaceholders, filteredLibrary: filteredLibraryPlaceholders, hasMore }
  }, [columns, customPlaceholders, libraryPlaceholders, search, isLargeDataset])

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose()
    } else if (e.key === 'Enter') {
      // Prioritize: current template custom -> library -> database columns
      if (filteredCustom.length > 0) {
        onSelect(filteredCustom[0].name)
      } else if (filteredLibrary.length > 0) {
        onSelect(filteredLibrary[0].name)
      } else if (filtered.length > 0) {
        onSelect(filtered[0].name)
      }
    }
  }

  const totalResults = filtered.length + filteredCustom.length + filteredLibrary.length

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
          {isLargeDataset && search.length < 2 && filteredCustom.length === 0 && filteredLibrary.length === 0 ? (
            <div className="text-center py-8">
              <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                <Search className="w-6 h-6 text-gray-400" />
              </div>
              <p className="text-sm font-medium text-gray-600">Type to search</p>
              <p className="text-xs text-gray-400 mt-1">{columns.length.toLocaleString()} fields available</p>
            </div>
          ) : totalResults === 0 ? (
            <p className="text-sm text-gray-500 text-center py-8">No fields found</p>
          ) : (
            <>
              {/* Custom Placeholders in This Template */}
              {filteredCustom.length > 0 && (
                <div>
                  <div className="sticky top-0 bg-gradient-to-r from-violet-50 to-purple-50 px-3 py-2 border-b border-violet-100 flex items-center gap-2">
                    <Sparkles className="w-3 h-3 text-violet-500" />
                    <span className="text-xs font-semibold text-violet-600 uppercase tracking-wider">In This Template</span>
                  </div>
                  {filteredCustom.map((placeholder) => {
                    const displayName = placeholder.name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
                    const scopeLabel = placeholder.scope === 'per_employee' ? 'Per Record' : 'Global'
                    return (
                      <button
                        key={`custom-${placeholder.name}`}
                        onClick={() => onSelect(placeholder.name)}
                        className="w-full flex items-start gap-3 px-4 py-3 hover:bg-violet-50 transition-colors text-left group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-violet-100 group-hover:bg-violet-200 flex items-center justify-center transition-colors flex-shrink-0 mt-0.5">
                          <Sparkles className="w-4 h-4 text-violet-500 group-hover:text-violet-600 transition-colors" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-800 group-hover:text-violet-700 transition-colors leading-tight">
                            {displayName}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-gray-500">{scopeLabel}</span>
                            <code className="text-xs text-violet-600 font-mono bg-violet-50 px-1.5 py-0.5 rounded">
                              @{placeholder.name}
                            </code>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Library Placeholders (saved for reuse) */}
              {filteredLibrary.length > 0 && (
                <div>
                  <div className="sticky top-0 bg-gradient-to-r from-amber-50 to-orange-50 px-3 py-2 border-b border-amber-100 flex items-center gap-2">
                    <Library className="w-3 h-3 text-amber-600" />
                    <span className="text-xs font-semibold text-amber-700 uppercase tracking-wider">Library</span>
                  </div>
                  {filteredLibrary.map((placeholder) => {
                    const scopeLabel = placeholder.scope === 'per_employee' ? 'Per Record' : 'Global'
                    return (
                      <button
                        key={`library-${placeholder.name}`}
                        onClick={() => onSelect(placeholder.name)}
                        className="w-full flex items-start gap-3 px-4 py-3 hover:bg-amber-50 transition-colors text-left group"
                      >
                        <div className="w-8 h-8 rounded-lg bg-amber-100 group-hover:bg-amber-200 flex items-center justify-center transition-colors flex-shrink-0 mt-0.5">
                          <Sparkles className="w-4 h-4 text-amber-600 group-hover:text-amber-700 transition-colors" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-gray-800 group-hover:text-amber-700 transition-colors leading-tight">
                            {placeholder.display_name}
                          </div>
                          <div className="flex items-center gap-2 mt-1">
                            <span className="text-xs text-gray-500">{scopeLabel}</span>
                            <code className="text-xs text-amber-600 font-mono bg-amber-50 px-1.5 py-0.5 rounded">
                              @{placeholder.name}
                            </code>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </div>
              )}

              {/* Database Columns Section */}
              {filtered.length > 0 && (
                <div>
                  <div className="sticky top-0 bg-gradient-to-r from-blue-50 to-indigo-50 px-3 py-2 border-b border-blue-100 flex items-center gap-2">
                    <Database className="w-3 h-3 text-blue-600" />
                    <span className="text-xs font-semibold text-blue-700 uppercase tracking-wider">Database Fields</span>
                    <span className="ml-auto text-xs text-blue-500 font-medium">{filtered.length}</span>
                  </div>
                  {Object.entries(groupedColumns).map(([tableName, cols]) => (
                    <div key={tableName}>
                      {Object.keys(groupedColumns).length > 1 && (
                        <div className="px-4 py-1.5 bg-slate-50 border-b border-slate-100">
                          <div className="flex items-center gap-1.5">
                            <Table2 className="w-3 h-3 text-slate-400" />
                            <span className="text-xs font-medium text-slate-600">{tableName}</span>
                          </div>
                        </div>
                      )}
                      {cols.map((col) => {
                        const TypeIcon = getColumnTypeIcon(col.base_type)
                        return (
                          <button
                            key={`${tableName}-${col.name}`}
                            onClick={() => onSelect(col.name)}
                            className="w-full flex items-start gap-3 px-4 py-3 hover:bg-blue-50 transition-colors text-left group"
                          >
                            <div className="w-8 h-8 rounded-lg bg-blue-50 group-hover:bg-blue-100 flex items-center justify-center transition-colors flex-shrink-0 mt-0.5">
                              <TypeIcon className="w-4 h-4 text-blue-400 group-hover:text-blue-600 transition-colors" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium text-gray-800 group-hover:text-blue-700 transition-colors leading-tight">
                                {col.display_name}
                              </div>
                              <div className="flex items-center gap-2 mt-1">
                                <span className="text-xs text-gray-500">{col.base_type?.split('/').pop() || 'field'}</span>
                                <code className="text-xs text-blue-600 font-mono bg-blue-50 px-1.5 py-0.5 rounded">
                                  @{col.name}
                                </code>
                              </div>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  ))}
                </div>
              )}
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

      const img = new window.Image()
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
