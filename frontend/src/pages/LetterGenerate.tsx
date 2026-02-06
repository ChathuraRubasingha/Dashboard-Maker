import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import { domToPng } from 'modern-screenshot'
import { jsPDF } from 'jspdf'
import {
  ArrowLeft,
  Loader2,
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  ChevronDown,
  Database,
  Sparkles,
  Check,
  RefreshCw,
  Search,
  X,
  Users,
  Mail,
  FileCheck,
  Eye,
  Zap,
  ArrowRight,
  Table2,
  Calendar,
  CopyPlus,
  Eraser,
  ChevronLeft,
  Send,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import { metabaseService } from '../services/metabaseService'
import LetterRenderer from '../components/LetterBuilder/LetterRenderer'
import type { ManualPlaceholderValue, PerEmployeeValues, LetterPdfPreviewResponse } from '../types'

type Step = 'records' | 'manual_values' | 'generate'

// Record option type for the dropdown
interface RecordOption {
  id: string
  label: string
  data?: Record<string, any>
}

// Field column definition for the grid
interface FieldColumn {
  name: string
  displayName: string
  type: 'database' | 'manual'
  inputType: 'text' | 'date' | 'textarea'
}

// Cell value with modification tracking
interface CellValue {
  value: string
  originalValue: string
  isModified: boolean
}

// Employee row with all field values
interface EmployeeRow {
  id: string
  label: string
  fields: Record<string, CellValue>
  isComplete: boolean
  emptyCount: number
}

// Step configuration
const STEP_CONFIG = {
  records: {
    number: 1,
    title: 'Select Recipients',
    description: 'Choose who will receive the letters',
    icon: Users,
    color: 'indigo',
  },
  manual_values: {
    number: 2,
    title: 'Review & Edit Data',
    description: 'Review and edit all field values before generating',
    icon: Table2,
    color: 'violet',
  },
  generate: {
    number: 3,
    title: 'Generate',
    description: 'Preview and download your letters',
    icon: FileCheck,
    color: 'emerald',
  },
}

// Rows per page for pagination
const ROWS_PER_PAGE = 50

// Records per page for recipient selection
const RECORDS_PER_PAGE = 24

// Filter operators
const FILTER_OPERATORS = [
  { value: '=', label: '= (equals)' },
  { value: '!=', label: '!= (not equals)' },
  { value: '>', label: '> (greater than)' },
  { value: '<', label: '< (less than)' },
  { value: '>=', label: '>= (greater or equal)' },
  { value: '<=', label: '<= (less or equal)' },
  { value: 'contains', label: 'contains' },
]

export default function LetterGenerate() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  // Wizard state
  const [currentStep, setCurrentStep] = useState<Step>('records')
  const [selectedRecords, setSelectedRecords] = useState<RecordOption[]>([])
  const [idColumn, setIdColumn] = useState('id')

  // Record search state
  const [searchQuery, setSearchQuery] = useState('')
  const [availableRecords, setAvailableRecords] = useState<RecordOption[]>([])
  const [isLoadingRecords, setIsLoadingRecords] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Filter state for SQL-style filtering
  const [filterColumn, setFilterColumn] = useState<string>('')
  const [filterOperator, setFilterOperator] = useState<string>('=')
  const [filterValue, setFilterValue] = useState<string>('')
  const [appliedFilter, setAppliedFilter] = useState<{ column: string; operator: string; value: string } | null>(null)

  // Pagination state for records
  const [recordsPage, setRecordsPage] = useState(1)

  // Manual placeholder values (legacy - kept for compatibility)
  const [globalValues, setGlobalValues] = useState<ManualPlaceholderValue[]>([])
  const [perEmployeeValues, setPerEmployeeValues] = useState<PerEmployeeValues[]>([])

  // NEW: Unified field grid state
  const [fieldColumns, setFieldColumns] = useState<FieldColumn[]>([])
  const [employeeRows, setEmployeeRows] = useState<EmployeeRow[]>([])
  const [gridPage, setGridPage] = useState(1)
  const [gridFilter, setGridFilter] = useState<'all' | 'incomplete' | 'complete'>('all')
  const [gridSearch, setGridSearch] = useState('')
  const [activeColumnMenu, setActiveColumnMenu] = useState<string | null>(null)
  const [customFillValue, setCustomFillValue] = useState('')
  const [showFillModal, setShowFillModal] = useState<string | null>(null)

  // Generation result
  const [generationResult, setGenerationResult] = useState<{
    success: boolean
    message: string
    jobId?: string
    letterCount: number
  } | null>(null)

  // PDF Preview state
  const [pdfPreview, setPdfPreview] = useState<LetterPdfPreviewResponse | null>(null)
  const [previewRecordId, setPreviewRecordId] = useState<string | null>(null)
  const [autoPreviewTriggered, setAutoPreviewTriggered] = useState(false)

  // All database columns for ID selection
  const [allColumns, setAllColumns] = useState<{ name: string; table: string }[]>([])

  // Frontend PDF generation state
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false)
  const letterRendererRef = useRef<HTMLDivElement>(null)

  // Fetch template
  const { data: template, isLoading } = useQuery({
    queryKey: ['letter-template', id],
    queryFn: () => letterService.getTemplate(Number(id)),
    enabled: !!id,
  })

  // Fetch columns when template is loaded
  useEffect(() => {
    const fetchColumns = async () => {
      if (!template) return

      if (template.data_source_type === 'visualization' && template.visualization_id) {
        try {
          const vizColumnsData = await letterService.getVisualizationColumns(
            template.visualization_id
          )
          const columns = vizColumnsData.columns.map((col) => ({
            name: col.name,
            table: vizColumnsData.visualization_name,
          }))
          setAllColumns(columns)
          if (columns.length > 0 && !columns.some((c) => c.name === idColumn)) {
            setIdColumn(columns[0].name)
          }
        } catch (error) {
          console.error('Failed to fetch visualization columns:', error)
        }
      } else if (template.database_id) {
        try {
          const metadata = await metabaseService.getDatabaseMetadata(template.database_id)
          const columns: { name: string; table: string }[] = []
          for (const table of metadata.tables || []) {
            for (const field of table.fields || []) {
              columns.push({ name: field.name, table: table.name })
            }
          }
          setAllColumns(columns)
          if (columns.length > 0 && !columns.some((c) => c.name === idColumn)) {
            setIdColumn(columns[0].name)
          }
        } catch (error) {
          console.error('Failed to fetch database columns:', error)
        }
      }
    }
    fetchColumns()
  }, [template])

  // Fetch available records
  useEffect(() => {
    const fetchRecords = async () => {
      if (!template || !idColumn) return

      setIsLoadingRecords(true)
      try {
        const response = await letterService.getAvailableRecords({
          template_id: Number(id),
          id_column: idColumn,
          search: searchQuery,
          // Pass filter params if applied
          filter_column: appliedFilter?.column,
          filter_operator: appliedFilter?.operator,
          filter_value: appliedFilter?.value,
        })

        if (!response.records || response.records.length === 0) {
          setAvailableRecords([])
          return
        }

        const records: RecordOption[] = response.records.map((r: any) => {
          const idValue = r[idColumn] ?? r.id ?? r.ID ?? r.Id ?? ''

          // Simply show the value from the selected ID column
          const label = String(idValue)
          return { id: String(idValue), label, data: r }
        })
        setAvailableRecords(records)
      } catch (error) {
        console.error('Failed to fetch records:', error)
        setAvailableRecords([])
      } finally {
        setIsLoadingRecords(false)
      }
    }

    const debounceTimer = setTimeout(fetchRecords, searchQuery ? 300 : 0)
    return () => clearTimeout(debounceTimer)
  }, [template, idColumn, searchQuery, id, appliedFilter])

  // Initialize manual values from template placeholders
  useEffect(() => {
    if (template) {
      const manualPlaceholders = template.placeholders.filter((p) => p.type === 'manual')
      const globalPlaceholders = manualPlaceholders.filter((p) => p.scope === 'global')
      setGlobalValues(
        globalPlaceholders.map((p) => ({ placeholder_name: p.name, value: '' }))
      )

      const dbPlaceholders = template.placeholders.filter((p) => p.type === 'database')
      const idPlaceholder = dbPlaceholders.find(
        (p) => p.name.toLowerCase().includes('id') || p.column?.toLowerCase().includes('id')
      )
      if (idPlaceholder) {
        setIdColumn(idPlaceholder.column || idPlaceholder.name)
      }
    }
  }, [template])

  // Update per-employee values when selected records change
  useEffect(() => {
    const perEmpPlaceholders = template?.placeholders.filter(
      (p) => p.type === 'manual' && p.scope === 'per_employee'
    )
    if (perEmpPlaceholders && perEmpPlaceholders.length > 0) {
      setPerEmployeeValues(
        selectedRecords.map((record) => ({
          employee_id: record.id,
          values: perEmpPlaceholders.map((p) => ({ placeholder_name: p.name, value: '' })),
        }))
      )
    }
  }, [selectedRecords, template])

  // NEW: Initialize unified field grid when records are selected
  useEffect(() => {
    if (!template || selectedRecords.length === 0) {
      setFieldColumns([])
      setEmployeeRows([])
      return
    }

    // Build columns from all placeholders
    const columns: FieldColumn[] = template.placeholders.map((p) => ({
      name: p.name,
      displayName: p.name.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      type: p.type as 'database' | 'manual',
      inputType: (p.inputType as 'text' | 'date' | 'textarea') || 'text',
    }))
    setFieldColumns(columns)

    // Build rows from selected records with pre-filled database values
    const rows: EmployeeRow[] = selectedRecords.map((record) => {
      const fields: Record<string, CellValue> = {}
      let emptyCount = 0

      columns.forEach((col) => {
        // For database fields, try to get value from record data
        let value = ''
        let originalValue = ''

        if (col.type === 'database' && record.data) {
          // Try to find the value in record data
          const dataValue = record.data[col.name] ?? record.data[col.name.toLowerCase()] ?? ''
          value = dataValue !== null && dataValue !== undefined ? String(dataValue) : ''
          originalValue = value
        }

        if (!value) emptyCount++

        fields[col.name] = {
          value,
          originalValue,
          isModified: false,
        }
      })

      return {
        id: record.id,
        label: record.label,
        fields,
        isComplete: emptyCount === 0,
        emptyCount,
      }
    })
    setEmployeeRows(rows)
    setGridPage(1)
  }, [selectedRecords, template])

  // PDF Preview mutation
  const previewMutation = useMutation({
    mutationFn: (recordId: string) => {
      // Get values from the grid for this specific employee
      const employeeRow = employeeRows.find((row) => row.id === recordId)
      const gridValues = employeeRow
        ? Object.entries(employeeRow.fields)
            .filter(([_, cell]) => cell.value.trim())
            .map(([fieldName, cell]) => ({
              placeholder_name: fieldName,
              value: cell.value,
            }))
        : perEmployeeValues.find((pev) => pev.employee_id === recordId)?.values.filter((v) => v.value)

      return letterService.previewLetterPdf({
        template_id: Number(id),
        employee_id: recordId,
        id_column: idColumn,
        global_values: globalValues.filter((v) => v.value),
        per_employee_values: gridValues,
      })
    },
    onSuccess: (result, recordId) => {
      setPdfPreview(result)
      setPreviewRecordId(recordId)
    },
  })

  // Auto-trigger preview when entering generate step
  useEffect(() => {
    if (currentStep === 'generate' && !autoPreviewTriggered && selectedRecords.length > 0) {
      setAutoPreviewTriggered(true)
      previewMutation.mutate(selectedRecords[0].id)
    }
  }, [currentStep, autoPreviewTriggered, selectedRecords])

  const mode = selectedRecords.length === 1 ? 'single' : 'bulk'

  // Convert grid data to per_employee_values format for backend
  const getFieldValuesForGeneration = () => {
    return employeeRows.map((row) => ({
      employee_id: row.id,
      values: Object.entries(row.fields)
        .filter(([_, cell]) => cell.value.trim()) // Only include non-empty values
        .map(([fieldName, cell]) => ({
          placeholder_name: fieldName,
          value: cell.value,
        })),
    }))
  }

  // Generate mutation - supports saving to database
  const generateMutation = useMutation({
    mutationFn: (params?: { save_to_db?: boolean; status?: 'not_issued' | 'issued' }) => {
      // Use grid values if we have them (new flow), otherwise fall back to legacy format
      const fieldValues = employeeRows.length > 0 ? getFieldValuesForGeneration() : perEmployeeValues.filter((pev) => pev.values.some((v) => v.value))

      return letterService.generateLetters({
        template_id: Number(id),
        mode: mode,
        employee_id: mode === 'single' ? selectedRecords[0]?.id : undefined,
        employee_ids: mode === 'bulk' ? selectedRecords.map((r) => r.id) : undefined,
        id_column: idColumn,
        global_values: globalValues.filter((v) => v.value),
        per_employee_values: fieldValues,
        save_to_db: params?.save_to_db ?? true,  // Default to saving
        status: params?.status ?? 'not_issued',
      })
    },
    onSuccess: (result) => {
      setGenerationResult({
        success: result.success,
        message: result.message,
        jobId: result.job_id,
        letterCount: result.letter_count,
      })
    },
    onError: (error: any) => {
      setGenerationResult({
        success: false,
        message: error.response?.data?.detail || 'Failed to generate letters',
        letterCount: 0,
      })
    },
  })

  // Download mutation
  const downloadMutation = useMutation({
    mutationFn: (jobId: string) => letterService.downloadGeneratedLetters(jobId),
    onSuccess: (blob) => {
      const filename =
        selectedRecords.length === 1
          ? `letter_${selectedRecords[0].id}.pdf`
          : `letters_bulk_${new Date().toISOString().split('T')[0]}.zip`
      letterService.downloadFile(blob, filename)
    },
  })

  // Frontend PDF Generation - supports saving to database with status
  const generateFrontendPdf = useCallback(async (status?: 'not_issued' | 'issued') => {
    if (!letterRendererRef.current || !template) return

    setIsGeneratingPdf(true)
    try {
      const dataUrl = await domToPng(letterRendererRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
      })

      const img = new window.Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = reject
        img.src = dataUrl
      })

      const pageSize = template.page_settings?.size || 'A4'
      const orientation = template.page_settings?.orientation || 'portrait'
      const pageSizes: Record<string, { width: number; height: number }> = {
        A4: { width: 210, height: 297 },
        Letter: { width: 216, height: 279 },
        Legal: { width: 216, height: 356 },
      }
      const size = pageSizes[pageSize] || pageSizes.A4

      const imgWidth = orientation === 'landscape' ? size.height : size.width
      const pageHeight = orientation === 'landscape' ? size.width : size.height
      const imgHeight = (img.height * imgWidth) / img.width

      const pdf = new jsPDF(orientation === 'landscape' ? 'l' : 'p', 'mm', pageSize.toLowerCase() as 'a4' | 'letter' | 'legal')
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

      const recordId = previewRecordId || selectedRecords[0]?.id || 'letter'
      const filename = `letter_${recordId.replace(/[^a-z0-9]/gi, '_')}.pdf`

      // If status is provided, save to database instead of just downloading
      if (status) {
        // Get PDF as base64
        const pdfBase64 = pdf.output('datauristring').split(',')[1]

        // Get employee data from current record
        const currentRecord = selectedRecords[0]
        const employeeData = pdfPreview?.employee_data || currentRecord?.data || {}
        const employeeName = employeeData[template.employee_name_column || 'emp_name'] ||
                           employeeData['name'] ||
                           employeeData['employee_name'] ||
                           currentRecord?.label ||
                           'Unknown'

        // Get field values for this employee from grid or preview
        const employeeRow = employeeRows.find(r => r.id === currentRecord?.id)
        const fieldValues: Record<string, any> = {}
        if (employeeRow) {
          Object.entries(employeeRow.fields).forEach(([key, cell]) => {
            fieldValues[key] = cell.value
          })
        } else if (pdfPreview?.employee_data) {
          Object.assign(fieldValues, pdfPreview.employee_data)
        }

        // Save to database
        const result = await letterService.saveGeneratedLetters({
          letters: [{
            template_id: template.id,
            template_name: template.name,
            employee_id: currentRecord?.id || recordId,
            employee_name: employeeName,
            field_values: fieldValues,
            pdf_data: pdfBase64,
            pdf_filename: filename,
          }],
          status: status,
        })

        setGenerationResult({
          success: result.success,
          message: status === 'issued' ? 'Letter saved and issued!' : 'Letter saved successfully',
          letterCount: result.count,
        })
      } else {
        // Just download
        pdf.save(filename)
        setGenerationResult({
          success: true,
          message: 'Letter downloaded successfully',
          letterCount: 1,
        })
      }
    } catch (error) {
      console.error('Failed to generate PDF:', error)
      setGenerationResult({
        success: false,
        message: 'Failed to generate PDF',
        letterCount: 0,
      })
    } finally {
      setIsGeneratingPdf(false)
    }
  }, [template, selectedRecords, previewRecordId, pdfPreview, employeeRows])

  // Toggle record selection
  const toggleRecordSelection = (record: RecordOption) => {
    setSelectedRecords((prev) => {
      const exists = prev.find((r) => r.id === record.id)
      if (exists) return prev.filter((r) => r.id !== record.id)
      return [...prev, record]
    })
  }

  const removeSelectedRecord = (recordId: string) => {
    setSelectedRecords((prev) => prev.filter((r) => r.id !== recordId))
  }

  // Pagination calculations for records
  const totalRecordsPages = useMemo(() =>
    Math.ceil(availableRecords.length / RECORDS_PER_PAGE),
    [availableRecords.length]
  )

  const paginatedRecords = useMemo(() => {
    const startIndex = (recordsPage - 1) * RECORDS_PER_PAGE
    return availableRecords.slice(startIndex, startIndex + RECORDS_PER_PAGE)
  }, [availableRecords, recordsPage])

  // Reset page when records change
  useEffect(() => {
    setRecordsPage(1)
  }, [availableRecords.length])

  // ============ NEW: Grid Helper Functions ============

  // Update a single cell value
  const updateCellValue = (rowId: string, fieldName: string, newValue: string) => {
    setEmployeeRows((prev) =>
      prev.map((row) => {
        if (row.id !== rowId) return row

        const originalValue = row.fields[fieldName]?.originalValue || ''
        const updatedFields = {
          ...row.fields,
          [fieldName]: {
            value: newValue,
            originalValue,
            isModified: newValue !== originalValue,
          },
        }

        // Recalculate completion status
        const emptyCount = Object.values(updatedFields).filter((f) => !f.value.trim()).length
        return {
          ...row,
          fields: updatedFields,
          isComplete: emptyCount === 0,
          emptyCount,
        }
      })
    )
  }

  // Copy first row value to all rows for a column
  const copyFirstToAll = (fieldName: string) => {
    const firstValue = employeeRows[0]?.fields[fieldName]?.value
    if (!firstValue) return

    setEmployeeRows((prev) =>
      prev.map((row) => {
        const originalValue = row.fields[fieldName]?.originalValue || ''
        const updatedFields = {
          ...row.fields,
          [fieldName]: {
            value: firstValue,
            originalValue,
            isModified: firstValue !== originalValue,
          },
        }
        const emptyCount = Object.values(updatedFields).filter((f) => !f.value.trim()).length
        return {
          ...row,
          fields: updatedFields,
          isComplete: emptyCount === 0,
          emptyCount,
        }
      })
    )
    setActiveColumnMenu(null)
  }

  // Fill empty cells only for a column
  const fillEmptyOnly = (fieldName: string, value: string) => {
    if (!value) return

    setEmployeeRows((prev) =>
      prev.map((row) => {
        const currentValue = row.fields[fieldName]?.value
        if (currentValue && currentValue.trim()) return row // Skip non-empty

        const originalValue = row.fields[fieldName]?.originalValue || ''
        const updatedFields = {
          ...row.fields,
          [fieldName]: {
            value,
            originalValue,
            isModified: value !== originalValue,
          },
        }
        const emptyCount = Object.values(updatedFields).filter((f) => !f.value.trim()).length
        return {
          ...row,
          fields: updatedFields,
          isComplete: emptyCount === 0,
          emptyCount,
        }
      })
    )
    setActiveColumnMenu(null)
    setShowFillModal(null)
    setCustomFillValue('')
  }

  // Clear all values for a column
  const clearColumn = (fieldName: string) => {
    setEmployeeRows((prev) =>
      prev.map((row) => {
        const originalValue = row.fields[fieldName]?.originalValue || ''
        const updatedFields = {
          ...row.fields,
          [fieldName]: {
            value: '',
            originalValue,
            isModified: originalValue !== '',
          },
        }
        const emptyCount = Object.values(updatedFields).filter((f) => !f.value.trim()).length
        return {
          ...row,
          fields: updatedFields,
          isComplete: emptyCount === 0,
          emptyCount,
        }
      })
    )
    setActiveColumnMenu(null)
  }

  // Get grid statistics
  const getGridStats = () => {
    const totalFields = employeeRows.length * fieldColumns.length
    const filledFields = employeeRows.reduce(
      (sum, row) => sum + Object.values(row.fields).filter((f) => f.value.trim()).length,
      0
    )
    const completeRows = employeeRows.filter((r) => r.isComplete).length
    const incompleteRows = employeeRows.length - completeRows
    const percentage = totalFields > 0 ? Math.round((filledFields / totalFields) * 100) : 0

    return { totalFields, filledFields, completeRows, incompleteRows, percentage }
  }

  // Get filtered and paginated rows
  const getFilteredRows = () => {
    let filtered = employeeRows

    // Apply search filter
    if (gridSearch) {
      const search = gridSearch.toLowerCase()
      filtered = filtered.filter((row) => row.label.toLowerCase().includes(search))
    }

    // Apply status filter
    if (gridFilter === 'incomplete') {
      filtered = filtered.filter((row) => !row.isComplete)
    } else if (gridFilter === 'complete') {
      filtered = filtered.filter((row) => row.isComplete)
    }

    return filtered
  }

  // Get paginated rows
  const getPaginatedRows = () => {
    const filtered = getFilteredRows()
    const start = (gridPage - 1) * ROWS_PER_PAGE
    const end = start + ROWS_PER_PAGE
    return filtered.slice(start, end)
  }

  const filteredRowCount = getFilteredRows().length
  const totalPages = Math.ceil(filteredRowCount / ROWS_PER_PAGE)

  // Get first empty cell for "jump to empty"
  const getFirstEmptyCell = (): { rowId: string; fieldName: string } | null => {
    for (const row of employeeRows) {
      for (const col of fieldColumns) {
        if (!row.fields[col.name]?.value.trim()) {
          return { rowId: row.id, fieldName: col.name }
        }
      }
    }
    return null
  }

  const manualPlaceholders = template?.placeholders.filter((p) => p.type === 'manual') || []

  const canProceed = () => {
    switch (currentStep) {
      case 'records':
        return selectedRecords.length > 0

      case 'manual_values':
        // NEW: All fields in all rows must be filled
        return employeeRows.length > 0 && employeeRows.every((row) => row.isComplete)

      case 'generate':
        return true

      default:
        return false
    }
  }

  const nextStep = () => {
    // Validate before proceeding
    if (currentStep === 'manual_values' && !canProceed()) {
      alert('Please fill all required placeholder values before proceeding')
      return
    }

    switch (currentStep) {
      case 'records':
        // Always go to Review & Edit step
        setCurrentStep('manual_values')
        break
      case 'manual_values':
        setAutoPreviewTriggered(false)
        setCurrentStep('generate')
        break
    }
  }

  const prevStep = () => {
    switch (currentStep) {
      case 'manual_values':
        setCurrentStep('records')
        break
      case 'generate':
        // Always go back to Review & Edit step
        setCurrentStep('manual_values')
        break
    }
  }

  // Always show Review & Edit step so users can edit all field values (database + manual)
  const steps: Step[] = ['records', 'manual_values', 'generate']

  const currentStepIndex = steps.indexOf(currentStep)

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="relative inline-block">
            <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-2xl shadow-indigo-500/30">
              <Mail className="w-10 h-10 text-white" />
            </div>
            <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-white shadow-lg flex items-center justify-center">
              <Loader2 className="w-5 h-5 text-indigo-600 animate-spin" />
            </div>
          </div>
          <p className="mt-6 text-slate-400 font-medium">Loading template...</p>
        </div>
      </div>
    )
  }

  if (!template) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="w-20 h-20 bg-red-500/20 backdrop-blur rounded-3xl flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-10 h-10 text-red-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">Template not found</h2>
          <p className="text-slate-400 mb-6">
            The template you're looking for doesn't exist or has been deleted.
          </p>
          <button
            onClick={() => navigate('/letters')}
            className="px-6 py-3 bg-white text-slate-900 font-semibold rounded-xl hover:bg-slate-100 transition-colors"
          >
            Back to Templates
          </button>
        </div>
      </div>
    )
  }

  const hasDataSource =
    template.database_id ||
    (template.data_source_type === 'visualization' && template.visualization_id)

  if (!hasDataSource) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="w-20 h-20 bg-amber-500/20 backdrop-blur rounded-3xl flex items-center justify-center mx-auto mb-6">
            <Database className="w-10 h-10 text-amber-400" />
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">No Data Source</h2>
          <p className="text-slate-400 mb-6">
            This template needs a data source configured before you can generate letters.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => navigate('/letters')}
              className="px-5 py-2.5 bg-slate-700 text-white font-semibold rounded-xl hover:bg-slate-600 transition-colors"
            >
              Back
            </button>
            <button
              onClick={() => navigate(`/letters/${id}`)}
              className="px-5 py-2.5 bg-amber-500 text-white font-semibold rounded-xl hover:bg-amber-600 transition-colors"
            >
              Edit Template
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-indigo-50/30">
      {/* Modern Header with Step Progress */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-slate-200/50 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6">
          <div className="flex items-center justify-between h-16">
            {/* Back & Title */}
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate(`/letters/${id}`)}
                className="p-2 hover:bg-slate-100 rounded-xl transition-colors group"
              >
                <ArrowLeft className="w-5 h-5 text-slate-400 group-hover:text-slate-600" />
              </button>
              <div>
                <h1 className="text-base font-bold text-slate-900">{template.name}</h1>
                <p className="text-xs text-slate-500">Generate Letters</p>
              </div>
            </div>

            {/* Step Progress - Horizontal Pills */}
            <div className="hidden md:flex items-center gap-2">
              {steps.map((step, index) => {
                const config = STEP_CONFIG[step]
                const isActive = currentStep === step
                const isCompleted = currentStepIndex > index
                const StepIcon = config.icon

                return (
                  <div key={step} className="flex items-center">
                    <button
                      onClick={() => {
                        if (isCompleted) {
                          setCurrentStep(step)
                        }
                      }}
                      disabled={!isCompleted && !isActive}
                      className={clsx(
                        'flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all',
                        isActive && 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-lg shadow-indigo-500/25',
                        isCompleted && !isActive && 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 cursor-pointer',
                        !isActive && !isCompleted && 'bg-slate-100 text-slate-400'
                      )}
                    >
                      {isCompleted && !isActive ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <StepIcon className="w-4 h-4" />
                      )}
                      <span className="hidden lg:inline">{config.title}</span>
                    </button>
                    {index < steps.length - 1 && (
                      <ChevronRight className={clsx(
                        'w-4 h-4 mx-1',
                        currentStepIndex > index ? 'text-emerald-400' : 'text-slate-300'
                      )} />
                    )}
                  </div>
                )
              })}
            </div>

            {/* Mobile Step Indicator */}
            <div className="md:hidden flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full">
              <span className="text-sm font-bold text-indigo-600">{currentStepIndex + 1}</span>
              <span className="text-sm text-slate-400">/</span>
              <span className="text-sm text-slate-500">{steps.length}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-6 py-8">
        {/* Step 1: Select Recipients */}
        {currentStep === 'records' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Step Header */}
            <div className="mb-8 text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-xl shadow-indigo-500/25 mb-4">
                <Users className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900">Select Recipients</h2>
              <p className="text-slate-500 mt-1">Choose records from your data source</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left Panel - Available Records */}
              <div className="lg:col-span-3">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  {/* Search Header */}
                  <div className="p-4 bg-gradient-to-r from-slate-50 to-slate-100/50 border-b border-slate-100">
                    <div className="flex items-center gap-3">
                      <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search records..."
                          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all placeholder:text-slate-400"
                        />
                      </div>
                      {/* ID Column Selector */}
                      <div className="relative">
                        <select
                          value={idColumn}
                          onChange={(e) => setIdColumn(e.target.value)}
                          className="appearance-none pl-3 pr-8 py-2.5 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer"
                        >
                          {allColumns.length > 0 ? (
                            allColumns.map((col) => (
                              <option key={`${col.table}.${col.name}`} value={col.name}>
                                {col.name}
                              </option>
                            ))
                          ) : (
                            template.placeholders
                              .filter((p) => p.type === 'database')
                              .map((p) => (
                                <option key={p.name} value={p.column || p.name}>
                                  {p.name}
                                </option>
                              ))
                          )}
                        </select>
                        <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                      </div>
                    </div>

                    {/* Filter Row */}
                    <div className="flex items-center gap-2 mt-3 pt-3 border-t border-slate-200/50">
                      <span className="text-xs font-medium text-slate-500 whitespace-nowrap">Filter:</span>
                      {/* Column Selector */}
                      <div className="relative">
                        <select
                          value={filterColumn}
                          onChange={(e) => setFilterColumn(e.target.value)}
                          className="appearance-none pl-2.5 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer min-w-[100px]"
                        >
                          <option value="">Select column</option>
                          {allColumns.length > 0 ? (
                            allColumns.map((col) => (
                              <option key={`filter-${col.table}.${col.name}`} value={col.name}>
                                {col.name}
                              </option>
                            ))
                          ) : (
                            template.placeholders
                              .filter((p) => p.type === 'database')
                              .map((p) => (
                                <option key={`filter-${p.name}`} value={p.column || p.name}>
                                  {p.name}
                                </option>
                              ))
                          )}
                        </select>
                        <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                      </div>
                      {/* Operator Selector */}
                      <div className="relative">
                        <select
                          value={filterOperator}
                          onChange={(e) => setFilterOperator(e.target.value)}
                          className="appearance-none pl-2.5 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 focus:ring-2 focus:ring-indigo-500 focus:border-transparent cursor-pointer"
                        >
                          {FILTER_OPERATORS.map((op) => (
                            <option key={op.value} value={op.value}>
                              {op.label}
                            </option>
                          ))}
                        </select>
                        <ChevronDown className="absolute right-1.5 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400 pointer-events-none" />
                      </div>
                      {/* Value Input */}
                      <input
                        type="text"
                        value={filterValue}
                        onChange={(e) => setFilterValue(e.target.value)}
                        placeholder="Value..."
                        className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-indigo-500 focus:border-transparent placeholder:text-slate-400 min-w-[80px]"
                      />
                      {/* Apply Button */}
                      <button
                        onClick={() => {
                          if (filterColumn && filterValue) {
                            setAppliedFilter({ column: filterColumn, operator: filterOperator, value: filterValue })
                            setRecordsPage(1)
                          }
                        }}
                        disabled={!filterColumn || !filterValue}
                        className="px-3 py-1.5 bg-indigo-500 text-white text-xs font-medium rounded-lg hover:bg-indigo-600 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
                      >
                        Apply
                      </button>
                      {/* Clear Button */}
                      {appliedFilter && (
                        <button
                          onClick={() => {
                            setAppliedFilter(null)
                            setFilterColumn('')
                            setFilterValue('')
                            setRecordsPage(1)
                          }}
                          className="px-2.5 py-1.5 text-slate-500 hover:text-slate-700 hover:bg-slate-100 text-xs font-medium rounded-lg transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {/* Active Filter Badge */}
                    {appliedFilter && (
                      <div className="mt-2 flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-indigo-100 text-indigo-700 rounded-full text-xs font-medium">
                          <Database className="w-3 h-3" />
                          {appliedFilter.column} {appliedFilter.operator} "{appliedFilter.value}"
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Records List */}
                  <div className="max-h-[420px] overflow-y-auto" ref={dropdownRef}>
                    {isLoadingRecords ? (
                      <div className="p-12 text-center">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-indigo-100 mb-3">
                          <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                        </div>
                        <p className="text-sm text-slate-500 font-medium">Loading records...</p>
                      </div>
                    ) : availableRecords.length === 0 ? (
                      <div className="p-12 text-center">
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-slate-100 mb-3">
                          <Search className="w-6 h-6 text-slate-400" />
                        </div>
                        <p className="text-sm font-medium text-slate-600">
                          {searchQuery ? 'No matching records' : 'No records found'}
                        </p>
                        <p className="text-xs text-slate-400 mt-1">
                          {searchQuery ? 'Try a different search term' : 'Check your data source configuration'}
                        </p>
                      </div>
                    ) : (
                      <>
                        {/* Header Row */}
                        <div className="px-4 py-3 border-b border-slate-200 bg-gradient-to-r from-slate-50 to-slate-100/50 flex items-center justify-between sticky top-0 z-10">
                          <div className="flex items-center gap-2">
                            <div className="w-1.5 h-1.5 rounded-full bg-green-500"></div>
                            <span className="text-xs font-bold text-slate-700">
                              {availableRecords.length} {availableRecords.length === 1 ? 'Record' : 'Records'} Available
                              {totalRecordsPages > 1 && (
                                <span className="text-slate-400 font-normal ml-1">
                                  (Page {recordsPage} of {totalRecordsPages})
                                </span>
                              )}
                            </span>
                          </div>
                          <button
                            onClick={() => {
                              const newSelections = [...selectedRecords]
                              for (const record of paginatedRecords) {
                                if (!newSelections.find(r => r.id === record.id)) {
                                  newSelections.push(record)
                                }
                              }
                              setSelectedRecords(newSelections)
                            }}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-all"
                          >
                            Select page
                          </button>
                        </div>
                        {/* Records */}
                        <div className="divide-y divide-slate-50">
                          {paginatedRecords.map((record) => {
                            const isSelected = selectedRecords.some(r => r.id === record.id)
                            return (
                              <button
                                key={record.id}
                                onClick={() => toggleRecordSelection(record)}
                                className={clsx(
                                  'w-full px-4 py-3.5 flex items-center gap-3 transition-all text-left group',
                                  isSelected
                                    ? 'bg-indigo-50/80'
                                    : 'hover:bg-slate-50'
                                )}
                              >
                                {/* Checkbox */}
                                <div className={clsx(
                                  'w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all flex-shrink-0',
                                  isSelected
                                    ? 'bg-indigo-500 border-indigo-500'
                                    : 'border-slate-300 bg-white group-hover:border-slate-400'
                                )}>
                                  {isSelected && <Check className="w-3 h-3 text-white" />}
                                </div>
                                {/* Record Info */}
                                <div className="flex-1 min-w-0">
                                  <p className={clsx(
                                    'text-sm font-medium truncate',
                                    isSelected ? 'text-indigo-900' : 'text-slate-700 group-hover:text-slate-900'
                                  )}>
                                    {record.label}
                                  </p>
                                </div>
                                {isSelected && (
                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <span className="text-xs font-medium text-indigo-600">Selected</span>
                                    <div className="w-2 h-2 rounded-full bg-indigo-500" />
                                  </div>
                                )}
                              </button>
                            )
                          })}
                        </div>

                        {/* Pagination Controls */}
                        {totalRecordsPages > 1 && (
                          <div className="px-4 py-3 border-t border-slate-200 bg-gradient-to-r from-slate-50 to-slate-100/50 flex items-center justify-between">
                            <button
                              onClick={() => setRecordsPage(p => Math.max(1, p - 1))}
                              disabled={recordsPage === 1}
                              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white disabled:hover:bg-transparent text-slate-600"
                            >
                              <ChevronLeft className="w-3.5 h-3.5" />
                              Previous
                            </button>
                            <div className="flex items-center gap-1">
                              {Array.from({ length: Math.min(5, totalRecordsPages) }, (_, i) => {
                                let pageNum: number
                                if (totalRecordsPages <= 5) {
                                  pageNum = i + 1
                                } else if (recordsPage <= 3) {
                                  pageNum = i + 1
                                } else if (recordsPage >= totalRecordsPages - 2) {
                                  pageNum = totalRecordsPages - 4 + i
                                } else {
                                  pageNum = recordsPage - 2 + i
                                }
                                return (
                                  <button
                                    key={pageNum}
                                    onClick={() => setRecordsPage(pageNum)}
                                    className={clsx(
                                      'w-7 h-7 text-xs font-medium rounded-lg transition-colors',
                                      recordsPage === pageNum
                                        ? 'bg-indigo-500 text-white'
                                        : 'text-slate-600 hover:bg-white'
                                    )}
                                  >
                                    {pageNum}
                                  </button>
                                )
                              })}
                            </div>
                            <button
                              onClick={() => setRecordsPage(p => Math.min(totalRecordsPages, p + 1))}
                              disabled={recordsPage === totalRecordsPages}
                              className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:bg-white disabled:hover:bg-transparent text-slate-600"
                            >
                              Next
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Panel - Selected */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden sticky top-24">
                  {/* Header */}
                  <div className="p-4 bg-gradient-to-r from-indigo-50 to-purple-50 border-b border-indigo-100">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-white rounded-lg shadow-sm flex items-center justify-center">
                          <FileText className="w-4 h-4 text-indigo-600" />
                        </div>
                        <span className="text-sm font-bold text-slate-900">Selected</span>
                      </div>
                      <span className={clsx(
                        'px-2.5 py-1 rounded-full text-xs font-bold',
                        selectedRecords.length > 0
                          ? 'bg-indigo-500 text-white'
                          : 'bg-slate-200 text-slate-500'
                      )}>
                        {selectedRecords.length}
                      </span>
                    </div>
                  </div>

                  {/* Selected List */}
                  <div className="max-h-[320px] overflow-y-auto">
                    {selectedRecords.length === 0 ? (
                      <div className="p-8 text-center">
                        <div className="w-12 h-12 bg-slate-100 rounded-xl flex items-center justify-center mx-auto mb-3">
                          <Mail className="w-6 h-6 text-slate-400" />
                        </div>
                        <p className="text-sm font-medium text-slate-600">No recipients selected</p>
                        <p className="text-xs text-slate-400 mt-1">Click records to add them</p>
                      </div>
                    ) : (
                      <div className="p-2 space-y-1">
                        {selectedRecords.map((record, index) => (
                          <div
                            key={record.id}
                            className="group flex items-center gap-2 px-3 py-2.5 rounded-xl hover:bg-slate-50 transition-colors"
                          >
                            <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">
                              {index + 1}
                            </span>
                            <span className="flex-1 text-sm font-medium text-slate-700 truncate">
                              {record.label}
                            </span>
                            <button
                              onClick={() => removeSelectedRecord(record.id)}
                              className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-100 rounded-lg transition-all"
                            >
                              <X className="w-3.5 h-3.5 text-red-500" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Clear All */}
                  {selectedRecords.length > 0 && (
                    <div className="p-3 border-t border-slate-100">
                      <button
                        onClick={() => setSelectedRecords([])}
                        className="w-full py-2 text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                      >
                        Clear all
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Navigation */}
            <div className="mt-8 flex items-center justify-between">
              <div className="text-sm text-slate-500">
                {selectedRecords.length > 0 && (
                  <span className="flex items-center gap-2">
                    <Zap className="w-4 h-4 text-amber-500" />
                    <span className="font-semibold text-slate-700">{selectedRecords.length}</span>
                    letter{selectedRecords.length > 1 ? 's' : ''} will be generated
                  </span>
                )}
              </div>
              <button
                onClick={nextStep}
                disabled={!canProceed()}
                className={clsx(
                  'flex items-center gap-2 px-6 py-3 font-semibold rounded-xl transition-all',
                  canProceed()
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white hover:from-indigo-600 hover:to-purple-600 shadow-lg shadow-indigo-500/25'
                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                )}
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Review & Edit Data - Excel-style Grid */}
        {currentStep === 'manual_values' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Progress Dashboard */}
            {(() => {
              const stats = getGridStats()
              return (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 mb-6">
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    {/* Progress Bar Section */}
                    <div className="flex-1">
                      <div className="flex items-center justify-between mb-2">
                        <h2 className="text-lg font-bold text-slate-900">Review & Edit Data</h2>
                        <span className="text-2xl font-bold text-slate-900">{stats.percentage}%</span>
                      </div>
                      <div className="h-3 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={clsx(
                            'h-full rounded-full transition-all duration-500',
                            stats.percentage === 100
                              ? 'bg-gradient-to-r from-emerald-500 to-green-500'
                              : 'bg-gradient-to-r from-violet-500 to-purple-500'
                          )}
                          style={{ width: `${stats.percentage}%` }}
                        />
                      </div>
                      <p className="text-sm text-slate-500 mt-2">
                        {stats.filledFields} of {stats.totalFields} fields completed
                      </p>
                    </div>

                    {/* Stats Cards */}
                    <div className="flex gap-4">
                      <div className="flex items-center gap-3 px-4 py-3 bg-emerald-50 rounded-xl border border-emerald-100">
                        <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center">
                          <Check className="w-5 h-5 text-emerald-600" />
                        </div>
                        <div>
                          <div className="text-xl font-bold text-emerald-700">{stats.completeRows}</div>
                          <div className="text-xs text-emerald-600 font-medium">Complete</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 rounded-xl border border-amber-100">
                        <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center">
                          <AlertCircle className="w-5 h-5 text-amber-600" />
                        </div>
                        <div>
                          <div className="text-xl font-bold text-amber-700">{stats.incompleteRows}</div>
                          <div className="text-xs text-amber-600 font-medium">Incomplete</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* Toolbar */}
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 mb-4">
              <div className="flex flex-wrap items-center gap-3">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={gridSearch}
                    onChange={(e) => {
                      setGridSearch(e.target.value)
                      setGridPage(1)
                    }}
                    placeholder="Search recipients..."
                    className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-violet-500 focus:border-transparent"
                  />
                </div>

                {/* Filter */}
                <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1">
                  {(['all', 'incomplete', 'complete'] as const).map((filter) => (
                    <button
                      key={filter}
                      onClick={() => {
                        setGridFilter(filter)
                        setGridPage(1)
                      }}
                      className={clsx(
                        'px-3 py-1.5 text-sm font-medium rounded-md transition-all',
                        gridFilter === filter
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      {filter === 'all' ? 'All' : filter === 'incomplete' ? 'Incomplete' : 'Complete'}
                    </button>
                  ))}
                </div>

                {/* Jump to Empty */}
                {getGridStats().incompleteRows > 0 && (
                  <button
                    onClick={() => {
                      const firstEmpty = getFirstEmptyCell()
                      if (firstEmpty) {
                        // Find the row and set filter to show it
                        setGridFilter('incomplete')
                        setGridPage(1)
                        // Focus the cell after a short delay
                        setTimeout(() => {
                          const cell = document.querySelector(`[data-cell="${firstEmpty.rowId}-${firstEmpty.fieldName}"]`) as HTMLInputElement
                          cell?.focus()
                        }, 100)
                      }
                    }}
                    className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-lg transition-colors"
                  >
                    <Zap className="w-4 h-4" />
                    Jump to Empty
                  </button>
                )}
              </div>
            </div>

            {/* Excel-style Grid */}
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  {/* Header */}
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200">
                      {/* Recipient Column */}
                      <th className="sticky left-0 z-20 bg-slate-50 px-4 py-3 text-left font-bold text-slate-700 border-r border-slate-200 min-w-[180px]">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-400" />
                          Recipient
                        </div>
                      </th>
                      {/* Field Columns */}
                      {fieldColumns.map((col) => (
                        <th key={col.name} className="px-3 py-3 text-left min-w-[160px] relative">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-bold text-slate-700 truncate">{col.displayName}</div>
                              <div className={clsx(
                                'text-[10px] font-medium px-1.5 py-0.5 rounded mt-1 inline-block',
                                col.type === 'database'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-violet-100 text-violet-700'
                              )}>
                                {col.type === 'database' ? '📊 Auto' : '✏️ Manual'}
                              </div>
                            </div>
                            {/* Column Menu Button */}
                            <div className="relative">
                              <button
                                onClick={() => setActiveColumnMenu(activeColumnMenu === col.name ? null : col.name)}
                                className="p-1.5 hover:bg-slate-200 rounded-md transition-colors"
                              >
                                <ChevronDown className="w-4 h-4 text-slate-500" />
                              </button>
                              {/* Column Dropdown Menu */}
                              {activeColumnMenu === col.name && (
                                <>
                                  <div
                                    className="fixed inset-0 z-30"
                                    onClick={() => setActiveColumnMenu(null)}
                                  />
                                  <div className="absolute right-0 top-full mt-1 w-56 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-40">
                                    <div className="px-3 py-1.5 text-xs font-bold text-slate-400 uppercase">
                                      Fill Column
                                    </div>
                                    <button
                                      onClick={() => copyFirstToAll(col.name)}
                                      disabled={!employeeRows[0]?.fields[col.name]?.value}
                                      className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                      <CopyPlus className="w-4 h-4 text-slate-400" />
                                      Copy first row to all
                                    </button>
                                    <button
                                      onClick={() => setShowFillModal(col.name)}
                                      className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                    >
                                      <Sparkles className="w-4 h-4 text-slate-400" />
                                      Fill empty cells...
                                    </button>
                                    {col.inputType === 'date' && (
                                      <button
                                        onClick={() => fillEmptyOnly(col.name, new Date().toISOString().split('T')[0])}
                                        className="w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                                      >
                                        <Calendar className="w-4 h-4 text-slate-400" />
                                        Fill with today's date
                                      </button>
                                    )}
                                    <div className="border-t border-slate-100 my-1" />
                                    <button
                                      onClick={() => clearColumn(col.name)}
                                      className="w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                                    >
                                      <Eraser className="w-4 h-4" />
                                      Clear all values
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </th>
                      ))}
                      {/* Status Column */}
                      <th className="px-4 py-3 w-20 text-center font-bold text-slate-700">Status</th>
                    </tr>
                  </thead>

                  {/* Body */}
                  <tbody className="divide-y divide-slate-100">
                    {getPaginatedRows().map((row, rowIndex) => (
                      <tr
                        key={row.id}
                        className={clsx(
                          'transition-colors',
                          row.isComplete ? 'bg-emerald-50/30' : 'hover:bg-slate-50'
                        )}
                      >
                        {/* Recipient Name */}
                        <td className={clsx(
                          'sticky left-0 z-10 px-4 py-2 border-r border-slate-200 font-medium',
                          row.isComplete ? 'bg-emerald-50/50' : 'bg-white'
                        )}>
                          <div className="flex items-center gap-2">
                            <span className={clsx(
                              'w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white flex-shrink-0',
                              row.isComplete
                                ? 'bg-emerald-500'
                                : 'bg-gradient-to-br from-violet-500 to-purple-500'
                            )}>
                              {(gridPage - 1) * ROWS_PER_PAGE + rowIndex + 1}
                            </span>
                            <span className="truncate text-slate-900">{row.label}</span>
                          </div>
                        </td>

                        {/* Field Cells */}
                        {fieldColumns.map((col) => {
                          const cell = row.fields[col.name]
                          const isEmpty = !cell?.value.trim()
                          return (
                            <td key={col.name} className="px-2 py-1.5">
                              {col.inputType === 'date' ? (
                                <input
                                  type="date"
                                  data-cell={`${row.id}-${col.name}`}
                                  value={cell?.value || ''}
                                  onChange={(e) => updateCellValue(row.id, col.name, e.target.value)}
                                  className={clsx(
                                    'w-full px-3 py-2 text-sm rounded-lg border transition-all',
                                    isEmpty
                                      ? 'border-amber-300 bg-amber-50 focus:ring-2 focus:ring-amber-500 focus:border-amber-500'
                                      : cell?.isModified
                                      ? 'border-blue-300 bg-blue-50 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                                      : 'border-slate-200 bg-white focus:ring-2 focus:ring-violet-500 focus:border-violet-500'
                                  )}
                                />
                              ) : col.inputType === 'textarea' ? (
                                <textarea
                                  data-cell={`${row.id}-${col.name}`}
                                  value={cell?.value || ''}
                                  onChange={(e) => updateCellValue(row.id, col.name, e.target.value)}
                                  placeholder={isEmpty ? 'Required' : ''}
                                  rows={2}
                                  className={clsx(
                                    'w-full px-3 py-2 text-sm rounded-lg border transition-all resize-none',
                                    isEmpty
                                      ? 'border-amber-300 bg-amber-50 placeholder:text-amber-400 focus:ring-2 focus:ring-amber-500 focus:border-amber-500'
                                      : cell?.isModified
                                      ? 'border-blue-300 bg-blue-50 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                                      : 'border-slate-200 bg-white focus:ring-2 focus:ring-violet-500 focus:border-violet-500'
                                  )}
                                />
                              ) : (
                                <input
                                  type="text"
                                  data-cell={`${row.id}-${col.name}`}
                                  value={cell?.value || ''}
                                  onChange={(e) => updateCellValue(row.id, col.name, e.target.value)}
                                  placeholder={isEmpty ? 'Required' : ''}
                                  className={clsx(
                                    'w-full px-3 py-2 text-sm rounded-lg border transition-all',
                                    isEmpty
                                      ? 'border-amber-300 bg-amber-50 placeholder:text-amber-400 focus:ring-2 focus:ring-amber-500 focus:border-amber-500'
                                      : cell?.isModified
                                      ? 'border-blue-300 bg-blue-50 focus:ring-2 focus:ring-blue-500 focus:border-blue-500'
                                      : 'border-slate-200 bg-white focus:ring-2 focus:ring-violet-500 focus:border-violet-500'
                                  )}
                                />
                              )}
                            </td>
                          )
                        })}

                        {/* Status */}
                        <td className="px-4 py-2 text-center">
                          {row.isComplete ? (
                            <span className="inline-flex items-center justify-center w-7 h-7 bg-emerald-100 rounded-full">
                              <Check className="w-4 h-4 text-emerald-600" />
                            </span>
                          ) : (
                            <span className="inline-flex items-center justify-center px-2 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">
                              {row.emptyCount}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                  <span className="text-sm text-slate-600">
                    Showing {(gridPage - 1) * ROWS_PER_PAGE + 1}-{Math.min(gridPage * ROWS_PER_PAGE, filteredRowCount)} of {filteredRowCount}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setGridPage((p) => Math.max(1, p - 1))}
                      disabled={gridPage === 1}
                      className="p-2 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1)
                        .filter((page) => {
                          if (totalPages <= 7) return true
                          if (page === 1 || page === totalPages) return true
                          if (Math.abs(page - gridPage) <= 1) return true
                          return false
                        })
                        .map((page, index, arr) => {
                          const showEllipsis = index > 0 && page - arr[index - 1] > 1
                          return (
                            <span key={page} className="flex items-center">
                              {showEllipsis && <span className="px-2 text-slate-400">...</span>}
                              <button
                                onClick={() => setGridPage(page)}
                                className={clsx(
                                  'w-8 h-8 rounded-lg text-sm font-medium transition-colors',
                                  gridPage === page
                                    ? 'bg-violet-500 text-white'
                                    : 'hover:bg-slate-200 text-slate-700'
                                )}
                              >
                                {page}
                              </button>
                            </span>
                          )
                        })}
                    </div>
                    <button
                      onClick={() => setGridPage((p) => Math.min(totalPages, p + 1))}
                      disabled={gridPage === totalPages}
                      className="p-2 hover:bg-slate-200 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Fill Value Modal */}
            {showFillModal && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-200 bg-gradient-to-r from-violet-50 to-purple-50">
                    <h3 className="text-lg font-bold text-slate-900">Fill Empty Cells</h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Enter a value to fill all empty cells in "{fieldColumns.find((c) => c.name === showFillModal)?.displayName}"
                    </p>
                  </div>
                  <div className="p-6">
                    {fieldColumns.find((c) => c.name === showFillModal)?.inputType === 'date' ? (
                      <input
                        type="date"
                        value={customFillValue}
                        onChange={(e) => setCustomFillValue(e.target.value)}
                        className="w-full px-4 py-3 border border-slate-300 rounded-xl text-base focus:ring-2 focus:ring-violet-500 focus:border-violet-500"
                      />
                    ) : fieldColumns.find((c) => c.name === showFillModal)?.inputType === 'textarea' ? (
                      <textarea
                        value={customFillValue}
                        onChange={(e) => setCustomFillValue(e.target.value)}
                        placeholder="Enter value..."
                        rows={4}
                        className="w-full px-4 py-3 border border-slate-300 rounded-xl text-base focus:ring-2 focus:ring-violet-500 focus:border-violet-500 resize-none"
                      />
                    ) : (
                      <input
                        type="text"
                        value={customFillValue}
                        onChange={(e) => setCustomFillValue(e.target.value)}
                        placeholder="Enter value..."
                        className="w-full px-4 py-3 border border-slate-300 rounded-xl text-base focus:ring-2 focus:ring-violet-500 focus:border-violet-500"
                        autoFocus
                      />
                    )}
                  </div>
                  <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
                    <button
                      onClick={() => {
                        setShowFillModal(null)
                        setCustomFillValue('')
                      }}
                      className="px-4 py-2 text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-lg transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => fillEmptyOnly(showFillModal, customFillValue)}
                      disabled={!customFillValue.trim()}
                      className="px-4 py-2 text-sm font-medium text-white bg-violet-500 hover:bg-violet-600 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Fill Empty Cells
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Navigation */}
            <div className="mt-6 flex items-center justify-between">
              <button
                onClick={prevStep}
                className="flex items-center gap-2 px-4 py-2.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              {canProceed() ? (
                <button
                  onClick={nextStep}
                  className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-green-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-green-600 shadow-lg shadow-emerald-500/25 transition-all"
                >
                  <Check className="w-5 h-5" />
                  Continue to Generate
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <div className="flex items-center gap-3 px-5 py-3 bg-amber-50 border border-amber-200 rounded-xl">
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                  <div>
                    <p className="text-sm font-semibold text-amber-800">
                      {getGridStats().incompleteRows} recipient{getGridStats().incompleteRows > 1 ? 's' : ''} incomplete
                    </p>
                    <p className="text-xs text-amber-600">Fill all fields to continue</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Step 3: Generate */}
        {currentStep === 'generate' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Step Header */}
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 shadow-lg shadow-emerald-500/25 flex items-center justify-center">
                  <Eye className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Preview & Generate</h2>
                  <p className="text-slate-500 text-sm">Review your letter before downloading</p>
                </div>
              </div>
              <button
                onClick={prevStep}
                className="flex items-center gap-2 px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Preview Panel */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  {/* Preview Header */}
                  <div className="px-5 py-4 bg-gradient-to-r from-slate-50 to-slate-100/50 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-white rounded-lg shadow-sm flex items-center justify-center">
                        <FileText className="w-4 h-4 text-emerald-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900">Letter Preview</h3>
                        <p className="text-xs text-slate-500">Exactly as it will appear in PDF</p>
                      </div>
                    </div>
                    {selectedRecords.length > 1 && (
                      <select
                        value={previewRecordId || selectedRecords[0]?.id}
                        onChange={(e) => {
                          setPreviewRecordId(e.target.value)
                          previewMutation.mutate(e.target.value)
                        }}
                        className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-sm font-medium focus:ring-2 focus:ring-emerald-500 focus:border-transparent cursor-pointer"
                      >
                        {selectedRecords.map((record) => (
                          <option key={record.id} value={record.id}>{record.label}</option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Preview Content */}
                  <div className="p-6 bg-gradient-to-br from-slate-100 to-slate-50 flex justify-center">
                    <div className="relative">
                      {previewMutation.isPending && (
                        <div className="bg-white rounded-xl flex flex-col items-center justify-center shadow-xl" style={{ width: '500px', height: '707px' }}>
                          <div className="w-16 h-16 rounded-2xl bg-emerald-100 flex items-center justify-center mb-4">
                            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
                          </div>
                          <p className="text-slate-500 font-medium">Generating preview...</p>
                        </div>
                      )}

                      {!previewMutation.isPending && pdfPreview && !pdfPreview.success && (
                        <div className="bg-white rounded-xl flex flex-col items-center justify-center p-8 shadow-xl" style={{ width: '500px', height: '707px' }}>
                          <div className="w-16 h-16 bg-red-100 rounded-2xl flex items-center justify-center mb-4">
                            <AlertCircle className="w-8 h-8 text-red-500" />
                          </div>
                          <h3 className="text-base font-bold text-slate-800 mb-2">Preview Failed</h3>
                          <p className="text-slate-400 text-center text-sm max-w-xs mb-4">
                            {pdfPreview.error || 'Record not found'}
                          </p>
                          <button
                            onClick={() => {
                              if (selectedRecords.length > 0) previewMutation.mutate(selectedRecords[0].id)
                            }}
                            className="text-sm text-emerald-600 hover:text-emerald-700 font-semibold"
                          >
                            Try Again
                          </button>
                        </div>
                      )}

                      {!previewMutation.isPending && pdfPreview && pdfPreview.success && pdfPreview.employee_data && (
                        <div className="bg-white rounded-xl overflow-hidden shadow-xl" style={{ width: '500px', height: '707px' }}>
                          <div style={{ transform: 'scale(0.63)', transformOrigin: 'top left', width: '794px', height: '1123px' }}>
                            <LetterRenderer
                              template={template}
                              employeeData={pdfPreview.employee_data}
                              manualValues={(() => {
                                // Use grid values if available (new flow)
                                const currentRecordId = previewRecordId || selectedRecords[0]?.id
                                const employeeRow = employeeRows.find((row) => row.id === currentRecordId)
                                if (employeeRow) {
                                  return Object.entries(employeeRow.fields)
                                    .filter(([_, cell]) => cell.value.trim())
                                    .map(([fieldName, cell]) => ({
                                      placeholder_name: fieldName,
                                      value: cell.value,
                                    }))
                                }
                                // Fallback to legacy format
                                return [
                                  ...globalValues.filter((v) => v.value),
                                  ...(perEmployeeValues.find((pev) => pev.employee_id === currentRecordId)?.values.filter((v) => v.value) || []),
                                ]
                              })()}
                              scale={1}
                            />
                          </div>
                        </div>
                      )}

                      {!previewMutation.isPending && pdfPreview && pdfPreview.success && !pdfPreview.employee_data && (pdfPreview.image_base64 || pdfPreview.pdf_base64) && (
                        <div className="bg-white rounded-xl overflow-hidden shadow-xl" style={{ width: '500px' }}>
                          {pdfPreview.image_base64 ? (
                            <img src={`data:image/png;base64,${pdfPreview.image_base64}`} alt="Letter Preview" className="w-full h-auto block" />
                          ) : (
                            <iframe
                              src={`data:application/pdf;base64,${pdfPreview.pdf_base64}#toolbar=0&navpanes=0&scrollbar=0&view=FitH`}
                              className="w-full border-0"
                              style={{ height: '707px' }}
                              title="Letter Preview"
                            />
                          )}
                        </div>
                      )}

                      {!previewMutation.isPending && !pdfPreview && (
                        <div className="bg-white rounded-xl flex flex-col items-center justify-center shadow-xl" style={{ width: '500px', height: '707px' }}>
                          <Loader2 className="w-8 h-8 text-slate-300 animate-spin mb-3" />
                          <p className="text-slate-400 text-sm">Loading preview...</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Hidden renderer for PDF capture */}
              {pdfPreview?.employee_data && template && (
                <div style={{ position: 'fixed', left: '-9999px', top: 0, zIndex: -9999, opacity: 0, pointerEvents: 'none' }}>
                  <LetterRenderer
                    ref={letterRendererRef}
                    template={template}
                    employeeData={pdfPreview.employee_data}
                    manualValues={(() => {
                      // Use grid values if available (new flow)
                      const currentRecordId = previewRecordId || selectedRecords[0]?.id
                      const employeeRow = employeeRows.find((row) => row.id === currentRecordId)
                      if (employeeRow) {
                        return Object.entries(employeeRow.fields)
                          .filter(([_, cell]) => cell.value.trim())
                          .map(([fieldName, cell]) => ({
                            placeholder_name: fieldName,
                            value: cell.value,
                          }))
                      }
                      // Fallback to legacy format
                      return [
                        ...globalValues.filter((v) => v.value),
                        ...(perEmployeeValues.find((pev) => pev.employee_id === currentRecordId)?.values.filter((v) => v.value) || []),
                      ]
                    })()}
                    scale={1}
                  />
                </div>
              )}

              {/* Actions Panel */}
              <div className="lg:col-span-1">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden sticky top-24">
                  {/* Summary Header */}
                  <div className="px-5 py-4 bg-gradient-to-r from-emerald-50 to-teal-50 border-b border-emerald-100">
                    <h3 className="text-sm font-bold text-slate-900">Generation Summary</h3>
                  </div>

                  <div className="p-5">
                    {/* Stats */}
                    <div className="space-y-4 mb-6">
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-slate-400" />
                          <span className="text-sm text-slate-600">Recipients</span>
                        </div>
                        <span className="text-sm font-bold text-slate-900">{selectedRecords.length}</span>
                      </div>
                      <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-slate-400" />
                          <span className="text-sm text-slate-600">Output Format</span>
                        </div>
                        <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-md">
                          {selectedRecords.length === 1 ? 'PDF' : 'ZIP'}
                        </span>
                      </div>
                    </div>

                    {/* Recipients Preview */}
                    <div className="mb-6">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wide mb-2">Recipients</div>
                      <div className="max-h-28 overflow-y-auto space-y-1">
                        {selectedRecords.slice(0, 5).map((record, i) => (
                          <div key={record.id} className="flex items-center gap-2 text-sm text-slate-600">
                            <span className="w-5 h-5 rounded bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-[10px] font-bold text-white">
                              {i + 1}
                            </span>
                            <span className="truncate">{record.label}</span>
                          </div>
                        ))}
                        {selectedRecords.length > 5 && (
                          <div className="text-xs text-slate-400 pl-7">+{selectedRecords.length - 5} more</div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-3">
                      {!generationResult ? (
                        <>
                          {/* Save Only Button */}
                          <button
                            onClick={() => {
                              if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                                generateFrontendPdf('not_issued')
                              } else {
                                generateMutation.mutate({ save_to_db: true, status: 'not_issued' })
                              }
                            }}
                            disabled={generateMutation.isPending || isGeneratingPdf}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {generateMutation.isPending || isGeneratingPdf ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Saving...
                              </>
                            ) : (
                              <>
                                <FileText className="w-5 h-5" />
                                Save Only
                              </>
                            )}
                          </button>

                          {/* Save & Issue Button */}
                          <button
                            onClick={() => {
                              if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                                generateFrontendPdf('issued')
                              } else {
                                generateMutation.mutate({ save_to_db: true, status: 'issued' })
                              }
                            }}
                            disabled={generateMutation.isPending || isGeneratingPdf}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {generateMutation.isPending || isGeneratingPdf ? (
                              <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Saving...
                              </>
                            ) : (
                              <>
                                <Send className="w-5 h-5" />
                                Save & Issue
                              </>
                            )}
                          </button>
                        </>
                      ) : generationResult.success ? (
                        <>
                          <div className="p-4 bg-emerald-50 rounded-xl flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
                              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-emerald-800">Success!</p>
                              <p className="text-xs text-emerald-600">{generationResult.letterCount} letter{generationResult.letterCount > 1 ? 's' : ''} saved</p>
                            </div>
                          </div>

                          {/* View Generated Letters Button */}
                          <button
                            onClick={() => navigate('/letters/generated')}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25 transition-all"
                          >
                            <Mail className="w-5 h-5" />
                            View Generated Letters
                          </button>

                          {/* Download Option */}
                          {selectedRecords.length > 1 && generationResult.jobId && (
                            <button
                              onClick={() => downloadMutation.mutate(generationResult.jobId!)}
                              disabled={downloadMutation.isPending}
                              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition-all disabled:opacity-50"
                            >
                              {downloadMutation.isPending ? (
                                <>
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                  Downloading...
                                </>
                              ) : (
                                <>
                                  <Download className="w-5 h-5" />
                                  Download ZIP
                                </>
                              )}
                            </button>
                          )}
                          {selectedRecords.length === 1 && (
                            <button
                              onClick={() => generateFrontendPdf()}
                              disabled={isGeneratingPdf}
                              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-100 text-slate-700 font-semibold rounded-xl hover:bg-slate-200 transition-all disabled:opacity-50"
                            >
                              {isGeneratingPdf ? (
                                <>
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                  Generating...
                                </>
                              ) : (
                                <>
                                  <Download className="w-5 h-5" />
                                  Download PDF
                                </>
                              )}
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="p-4 bg-red-50 rounded-xl flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center flex-shrink-0">
                              <AlertCircle className="w-5 h-5 text-red-500" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-red-800">Generation Failed</p>
                              <p className="text-xs text-red-600">{generationResult.message}</p>
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setGenerationResult(null)
                              if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                                generateFrontendPdf('not_issued')
                              } else {
                                generateMutation.mutate({ save_to_db: true, status: 'not_issued' })
                              }
                            }}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-slate-900 text-white font-semibold rounded-xl hover:bg-slate-800 transition-all"
                          >
                            <RefreshCw className="w-5 h-5" />
                            Try Again
                          </button>
                        </>
                      )}
                    </div>

                    {/* Refresh Preview */}
                    <div className="mt-4 pt-4 border-t border-slate-100">
                      <button
                        onClick={() => {
                          const previewId = previewRecordId || selectedRecords[0]?.id
                          if (previewId) previewMutation.mutate(previewId)
                        }}
                        disabled={previewMutation.isPending}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-slate-600 hover:bg-slate-50 rounded-xl text-sm font-medium transition-colors"
                      >
                        <RefreshCw className={clsx('w-4 h-4', previewMutation.isPending && 'animate-spin')} />
                        Refresh Preview
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
