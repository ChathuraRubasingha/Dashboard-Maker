import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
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
  Settings2,
  Check,
  RefreshCw,
  Pencil,
  Search,
  X,
  Users,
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

export default function LetterGenerate() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  // Wizard state - simplified (no mode selection)
  const [currentStep, setCurrentStep] = useState<Step>('records')
  const [selectedRecords, setSelectedRecords] = useState<RecordOption[]>([])
  const [idColumn, setIdColumn] = useState('id')

  // Record search state
  const [searchQuery, setSearchQuery] = useState('')
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [availableRecords, setAvailableRecords] = useState<RecordOption[]>([])
  const [isLoadingRecords, setIsLoadingRecords] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Manual placeholder values
  const [globalValues, setGlobalValues] = useState<ManualPlaceholderValue[]>([])
  const [perEmployeeValues, setPerEmployeeValues] = useState<PerEmployeeValues[]>([])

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

  // Fetch available records when dropdown opens or search changes
  useEffect(() => {
    const fetchRecords = async () => {
      // Only fetch when dropdown is open or when idColumn changes (initial load)
      if (!template || !idColumn) {
        console.log('[fetchRecords] Skipping - template or idColumn not ready:', { template: !!template, idColumn })
        return
      }

      console.log('[fetchRecords] Starting fetch:', { template_id: id, idColumn, searchQuery, isDropdownOpen })
      setIsLoadingRecords(true)
      try {
        // Use the letter service to get available records
        const response = await letterService.getAvailableRecords({
          template_id: Number(id),
          id_column: idColumn,
          search: searchQuery,
          limit: 50,
        })

        console.log('[fetchRecords] API response:', response)

        if (!response.records || response.records.length === 0) {
          console.log('[fetchRecords] No records returned from API')
          setAvailableRecords([])
          return
        }

        const records: RecordOption[] = response.records.map((r: any) => {
          // Get the value from the id column, or try common id fields
          const idValue = r[idColumn] ?? r.id ?? r.ID ?? r.Id ?? ''

          // Build a descriptive label by combining ID with name-like fields
          const nameFields = ['name', 'Name', 'NAME', 'title', 'Title', 'description', 'label', 'email', 'username']
          let extraInfo = ''
          for (const field of nameFields) {
            if (r[field] && String(r[field]) !== String(idValue)) {
              extraInfo = String(r[field])
              break
            }
          }

          const label = extraInfo ? `${idValue} - ${extraInfo}` : String(idValue)

          return {
            id: String(idValue),
            label: label,
            data: r,
          }
        })

        console.log('[fetchRecords] Mapped records:', records)
        setAvailableRecords(records)
      } catch (error) {
        console.error('[fetchRecords] Failed to fetch records:', error)
        setAvailableRecords([])
      } finally {
        setIsLoadingRecords(false)
      }
    }

    // Always fetch records when template and idColumn are ready
    // Debounce search queries, but fetch immediately on initial load
    const debounceTimer = setTimeout(fetchRecords, searchQuery ? 300 : 0)
    return () => clearTimeout(debounceTimer)
  }, [template, idColumn, searchQuery, id])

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

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // PDF Preview mutation
  const previewMutation = useMutation({
    mutationFn: (recordId: string) =>
      letterService.previewLetterPdf({
        template_id: Number(id),
        employee_id: recordId,
        id_column: idColumn,
        global_values: globalValues.filter((v) => v.value),
        per_employee_values: perEmployeeValues
          .find((pev) => pev.employee_id === recordId)
          ?.values.filter((v) => v.value),
      }),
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

  // Determine mode based on selection count
  const mode = selectedRecords.length === 1 ? 'single' : 'bulk'

  // Generate mutation (for bulk - backend)
  const generateMutation = useMutation({
    mutationFn: () =>
      letterService.generateLetters({
        template_id: Number(id),
        mode: mode,
        employee_id: mode === 'single' ? selectedRecords[0]?.id : undefined,
        employee_ids: mode === 'bulk' ? selectedRecords.map((r) => r.id) : undefined,
        id_column: idColumn,
        global_values: globalValues.filter((v) => v.value),
        per_employee_values: perEmployeeValues.filter((pev) =>
          pev.values.some((v) => v.value)
        ),
      }),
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

  // Download mutation (for backend-generated files - used for bulk)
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

  /**
   * Frontend PDF Generation
   * Uses the same domToPng + jsPDF approach as LetterBuilder template export.
   * This produces pixel-perfect PDFs matching the editor exactly.
   */
  const generateFrontendPdf = useCallback(async () => {
    if (!letterRendererRef.current || !template) return

    setIsGeneratingPdf(true)
    try {
      // Capture the rendered letter as PNG
      const dataUrl = await domToPng(letterRendererRef.current, {
        scale: 2, // 2x scale for better quality
        backgroundColor: '#ffffff',
      })

      // Load the image to get dimensions
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = reject
        img.src = dataUrl
      })

      // Calculate PDF dimensions (A4 by default)
      const pageSize = template.page_settings?.size || 'A4'
      const orientation = template.page_settings?.orientation || 'portrait'

      // Page sizes in mm
      const pageSizes: Record<string, { width: number; height: number }> = {
        A4: { width: 210, height: 297 },
        Letter: { width: 216, height: 279 },
        Legal: { width: 216, height: 356 },
      }
      const size = pageSizes[pageSize] || pageSizes.A4

      const imgWidth = orientation === 'landscape' ? size.height : size.width
      const pageHeight = orientation === 'landscape' ? size.width : size.height
      const imgHeight = (img.height * imgWidth) / img.width

      // Create PDF
      const pdf = new jsPDF(orientation === 'landscape' ? 'l' : 'p', 'mm', pageSize.toLowerCase() as 'a4' | 'letter' | 'legal')
      let heightLeft = imgHeight
      let position = 0

      // Add first page
      pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight)
      heightLeft -= pageHeight

      // Add additional pages if content overflows
      while (heightLeft > 0) {
        position = heightLeft - imgHeight
        pdf.addPage()
        pdf.addImage(dataUrl, 'PNG', 0, position, imgWidth, imgHeight)
        heightLeft -= pageHeight
      }

      // Save the PDF
      const recordId = previewRecordId || selectedRecords[0]?.id || 'letter'
      pdf.save(`letter_${recordId.replace(/[^a-z0-9]/gi, '_')}.pdf`)

      setGenerationResult({
        success: true,
        message: 'Letter generated successfully',
        letterCount: 1,
      })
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
  }, [template, selectedRecords, previewRecordId])

  // Toggle record selection
  const toggleRecordSelection = (record: RecordOption) => {
    setSelectedRecords((prev) => {
      const exists = prev.find((r) => r.id === record.id)
      if (exists) {
        return prev.filter((r) => r.id !== record.id)
      }
      return [...prev, record]
    })
  }

  // Remove a selected record
  const removeSelectedRecord = (recordId: string) => {
    setSelectedRecords((prev) => prev.filter((r) => r.id !== recordId))
  }

  const manualPlaceholders = template?.placeholders.filter((p) => p.type === 'manual') || []
  const globalPlaceholders = manualPlaceholders.filter((p) => p.scope === 'global')
  const perEmployeePlaceholders = manualPlaceholders.filter((p) => p.scope === 'per_employee')

  const canProceed = () => {
    switch (currentStep) {
      case 'records':
        return selectedRecords.length > 0
      case 'manual_values':
        return true
      case 'generate':
        return true
      default:
        return false
    }
  }

  const nextStep = () => {
    switch (currentStep) {
      case 'records':
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setAutoPreviewTriggered(false)
          setCurrentStep('generate')
        }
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
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setCurrentStep('records')
        }
        break
    }
  }

  const totalSteps = manualPlaceholders.length > 0 ? 3 : 2
  const getCurrentStepNumber = () => {
    switch (currentStep) {
      case 'records': return 1
      case 'manual_values': return 2
      case 'generate': return manualPlaceholders.length > 0 ? 3 : 2
      default: return 1
    }
  }

  // All available records (we show checkboxes instead of filtering out selected)
  const filteredRecords = useMemo(() => {
    return availableRecords
  }, [availableRecords])

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/30 flex items-center justify-center">
        <div className="text-center">
          <div className="relative inline-block">
            <div className="w-16 h-16 rounded-full border-4 border-amber-100" />
            <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-amber-500 border-t-transparent animate-spin" />
          </div>
          <p className="mt-4 text-gray-500 font-medium">Loading template...</p>
        </div>
      </div>
    )
  }

  if (!template) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/30 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="w-20 h-20 bg-red-100 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-red-100">
            <AlertCircle className="w-10 h-10 text-red-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Template not found</h2>
          <p className="text-gray-500 mb-6">
            The template you're looking for doesn't exist or has been deleted.
          </p>
          <button
            onClick={() => navigate('/letters')}
            className="px-6 py-3 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-colors"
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
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/30 flex items-center justify-center">
        <div className="text-center max-w-md px-6">
          <div className="w-20 h-20 bg-amber-100 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-lg shadow-amber-100">
            <Database className="w-10 h-10 text-amber-500" />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">No Data Source</h2>
          <p className="text-gray-500 mb-6">
            This template needs a data source configured before you can generate letters.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => navigate('/letters')}
              className="px-5 py-2.5 bg-gray-100 text-gray-700 font-semibold rounded-xl hover:bg-gray-200 transition-colors"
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-amber-50/30">
      {/* Minimal Header */}
      <header className="bg-white/70 backdrop-blur-xl border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate(`/letters/${id}`)}
                className="p-2 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <ArrowLeft className="w-5 h-5 text-gray-500" />
              </button>
              <div>
                <h1 className="text-lg font-bold text-gray-900">{template.name}</h1>
                <p className="text-sm text-gray-500">Generate Letters</p>
              </div>
            </div>

            {/* Step indicator */}
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-500">Step</span>
              <span className="text-sm font-bold text-amber-600">{getCurrentStepNumber()}</span>
              <span className="text-sm text-gray-400">of {totalSteps}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Step 1: Select Records - Modern two-panel design */}
        {currentStep === 'records' && (
          <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Select Recipients</h2>
              <p className="text-gray-500 mt-1">Choose records from your data source to generate letters</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left Panel - Available Records */}
              <div className="lg:col-span-3 bg-white rounded-2xl border border-gray-200 overflow-hidden">
                {/* Search Header */}
                <div className="p-4 border-b border-gray-100 bg-gray-50/50">
                  <div className="flex items-center gap-3">
                    <div className="relative flex-1">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onFocus={() => setIsDropdownOpen(true)}
                        placeholder="Search records..."
                        className="w-full pl-9 pr-3 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-amber-500 focus:border-transparent transition-all"
                      />
                    </div>
                    {/* ID Column Selector - Compact */}
                    <div className="relative">
                      <select
                        value={idColumn}
                        onChange={(e) => setIdColumn(e.target.value)}
                        className="appearance-none pl-3 pr-8 py-2.5 bg-white border border-gray-200 rounded-lg text-sm font-medium text-gray-700 focus:ring-2 focus:ring-amber-500 focus:border-transparent cursor-pointer"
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
                      <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    </div>
                  </div>
                </div>

                {/* Records List */}
                <div className="max-h-[400px] overflow-y-auto" ref={dropdownRef}>
                  {isLoadingRecords ? (
                    <div className="p-8 text-center">
                      <Loader2 className="w-6 h-6 text-amber-500 animate-spin mx-auto mb-2" />
                      <p className="text-sm text-gray-500">Loading records...</p>
                    </div>
                  ) : filteredRecords.length === 0 ? (
                    <div className="p-8 text-center">
                      <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
                        <Search className="w-5 h-5 text-gray-400" />
                      </div>
                      <p className="text-sm font-medium text-gray-600">
                        {searchQuery ? 'No matching records' : 'No records found'}
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        {searchQuery ? 'Try a different search term' : 'Check your data source configuration'}
                      </p>
                    </div>
                  ) : (
                    <>
                      {/* Select All Header */}
                      {filteredRecords.length > 0 && (
                        <div className="px-4 py-2 border-b border-gray-100 bg-gray-50/30 flex items-center justify-between">
                          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                            {filteredRecords.length} Available
                          </span>
                          <button
                            onClick={() => {
                              // Select all filtered records
                              const newSelections = [...selectedRecords]
                              for (const record of filteredRecords) {
                                if (!newSelections.find(r => r.id === record.id)) {
                                  newSelections.push(record)
                                }
                              }
                              setSelectedRecords(newSelections)
                            }}
                            className="text-xs font-medium text-amber-600 hover:text-amber-700 transition-colors"
                          >
                            Select all
                          </button>
                        </div>
                      )}
                      {/* Records */}
                      {filteredRecords.map((record) => {
                        const isSelected = selectedRecords.some(r => r.id === record.id)
                        return (
                          <button
                            key={record.id}
                            onClick={() => toggleRecordSelection(record)}
                            className={clsx(
                              'w-full px-4 py-3 flex items-center gap-3 border-b border-gray-50 transition-all',
                              isSelected
                                ? 'bg-amber-50'
                                : 'hover:bg-gray-50'
                            )}
                          >
                            {/* Checkbox */}
                            <div className={clsx(
                              'w-5 h-5 rounded border-2 flex items-center justify-center transition-all flex-shrink-0',
                              isSelected
                                ? 'bg-amber-500 border-amber-500'
                                : 'border-gray-300 bg-white'
                            )}>
                              {isSelected && <Check className="w-3 h-3 text-white" />}
                            </div>
                            {/* Record Info */}
                            <div className="flex-1 text-left min-w-0">
                              <div className="font-medium text-gray-900 truncate">{record.label}</div>
                            </div>
                          </button>
                        )
                      })}
                    </>
                  )}
                </div>
              </div>

              {/* Right Panel - Selected Records */}
              <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 overflow-hidden flex flex-col">
                {/* Header */}
                <div className="p-4 border-b border-gray-100 bg-gray-50/50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 bg-amber-100 rounded-full flex items-center justify-center">
                        <Users className="w-3.5 h-3.5 text-amber-600" />
                      </div>
                      <span className="text-sm font-semibold text-gray-900">Selected</span>
                    </div>
                    <span className={clsx(
                      'px-2 py-0.5 rounded-full text-xs font-bold',
                      selectedRecords.length > 0
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-gray-100 text-gray-500'
                    )}>
                      {selectedRecords.length}
                    </span>
                  </div>
                </div>

                {/* Selected List */}
                <div className="flex-1 overflow-y-auto max-h-[360px]">
                  {selectedRecords.length === 0 ? (
                    <div className="p-6 text-center h-full flex flex-col items-center justify-center">
                      <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center mb-2">
                        <FileText className="w-5 h-5 text-gray-400" />
                      </div>
                      <p className="text-sm text-gray-500">No records selected</p>
                      <p className="text-xs text-gray-400 mt-1">Click records to add them</p>
                    </div>
                  ) : (
                    <div className="p-2">
                      {selectedRecords.map((record) => (
                        <div
                          key={record.id}
                          className="group flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 transition-colors"
                        >
                          <div className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0" />
                          <span className="flex-1 text-sm font-medium text-gray-700 truncate">
                            {record.label}
                          </span>
                          <button
                            onClick={() => removeSelectedRecord(record.id)}
                            className="opacity-0 group-hover:opacity-100 p-1 hover:bg-gray-200 rounded transition-all"
                          >
                            <X className="w-3.5 h-3.5 text-gray-500" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Clear All */}
                {selectedRecords.length > 0 && (
                  <div className="p-3 border-t border-gray-100">
                    <button
                      onClick={() => setSelectedRecords([])}
                      className="w-full py-2 text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    >
                      Clear all
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Navigation */}
            <div className="mt-8 flex items-center justify-between">
              <div className="text-sm text-gray-500">
                {selectedRecords.length > 0 && (
                  <span>
                    <span className="font-semibold text-gray-900">{selectedRecords.length}</span>
                    {' '}record{selectedRecords.length > 1 ? 's' : ''} will receive letters
                  </span>
                )}
              </div>
              <button
                onClick={nextStep}
                disabled={!canProceed()}
                className={clsx(
                  'flex items-center gap-2 px-6 py-3 font-semibold rounded-xl transition-all',
                  canProceed()
                    ? 'bg-gray-900 text-white hover:bg-gray-800 shadow-lg'
                    : 'bg-gray-100 text-gray-400 cursor-not-allowed'
                )}
              >
                Continue
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Manual Values - Enhanced UX */}
        {currentStep === 'manual_values' && (
          <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="mb-8">
              <h2 className="text-2xl font-bold text-gray-900">Fill Manual Values</h2>
              <p className="text-gray-500 mt-1">
                These fields are not in your database and need to be filled manually
              </p>
            </div>

            {manualPlaceholders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center">
                <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Check className="w-8 h-8 text-green-500" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No Manual Values Required</h3>
                <p className="text-gray-500">All placeholders in your template are mapped to database fields.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Global Values Section */}
                {globalPlaceholders.length > 0 && (
                  <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 bg-violet-100 rounded-lg flex items-center justify-center">
                          <Sparkles className="w-4 h-4 text-violet-600" />
                        </div>
                        <div>
                          <h3 className="text-sm font-semibold text-gray-900">Global Values</h3>
                          <p className="text-xs text-gray-500">Same value for all {selectedRecords.length} recipient{selectedRecords.length > 1 ? 's' : ''}</p>
                        </div>
                      </div>
                    </div>
                    <div className="p-5 space-y-4">
                      {globalValues.map((gv, index) => {
                        const placeholder = globalPlaceholders.find(p => p.name === gv.placeholder_name)
                        const inputType = placeholder?.inputType || 'text'
                        return (
                          <div key={gv.placeholder_name} className="flex items-start gap-4">
                            <div className="w-40 flex-shrink-0">
                              <label className="block text-sm font-medium text-gray-700 mb-1">
                                {gv.placeholder_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                              </label>
                              <span className="text-xs text-gray-400 font-mono">@{'{' + gv.placeholder_name + '}'}</span>
                            </div>
                            <div className="flex-1">
                              {inputType === 'textarea' ? (
                                <textarea
                                  value={gv.value}
                                  onChange={(e) => {
                                    const newValues = [...globalValues]
                                    newValues[index] = { ...gv, value: e.target.value }
                                    setGlobalValues(newValues)
                                  }}
                                  placeholder={`Enter ${gv.placeholder_name.replace(/_/g, ' ')}...`}
                                  rows={3}
                                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all resize-none"
                                />
                              ) : inputType === 'date' ? (
                                <input
                                  type="date"
                                  value={gv.value}
                                  onChange={(e) => {
                                    const newValues = [...globalValues]
                                    newValues[index] = { ...gv, value: e.target.value }
                                    setGlobalValues(newValues)
                                  }}
                                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
                                />
                              ) : (
                                <input
                                  type="text"
                                  value={gv.value}
                                  onChange={(e) => {
                                    const newValues = [...globalValues]
                                    newValues[index] = { ...gv, value: e.target.value }
                                    setGlobalValues(newValues)
                                  }}
                                  placeholder={`Enter ${gv.placeholder_name.replace(/_/g, ' ')}...`}
                                  className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-violet-500 focus:border-transparent transition-all"
                                />
                              )}
                            </div>
                            {gv.value && (
                              <div className="w-6 h-6 bg-green-100 rounded-full flex items-center justify-center flex-shrink-0 mt-2">
                                <Check className="w-3.5 h-3.5 text-green-600" />
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}

                {/* Per-Employee Values Section */}
                {perEmployeePlaceholders.length > 0 && (
                  <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
                            <Users className="w-4 h-4 text-indigo-600" />
                          </div>
                          <div>
                            <h3 className="text-sm font-semibold text-gray-900">Per-Recipient Values</h3>
                            <p className="text-xs text-gray-500">Different value for each recipient</p>
                          </div>
                        </div>
                        {/* Completion Progress */}
                        <div className="flex items-center gap-3">
                          {(() => {
                            const filledCount = perEmployeeValues.filter(pev =>
                              pev.values.every(v => v.value.trim() !== '')
                            ).length
                            const totalCount = perEmployeeValues.length
                            const allFilled = filledCount === totalCount
                            return (
                              <>
                                <span className={clsx(
                                  'text-xs font-medium',
                                  allFilled ? 'text-green-600' : 'text-amber-600'
                                )}>
                                  {filledCount}/{totalCount} complete
                                </span>
                                {perEmployeeValues.length > 1 && perEmployeeValues[0]?.values.some(v => v.value) && (
                                  <button
                                    onClick={() => {
                                      // Copy first row values to all rows
                                      const firstRowValues = perEmployeeValues[0].values
                                      setPerEmployeeValues(perEmployeeValues.map(pev => ({
                                        ...pev,
                                        values: pev.values.map((v, i) => ({
                                          ...v,
                                          value: firstRowValues[i]?.value || v.value
                                        }))
                                      })))
                                    }}
                                    className="px-3 py-1.5 text-xs font-medium text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors"
                                  >
                                    Copy first to all
                                  </button>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      </div>
                    </div>

                    {/* Table for per-employee values */}
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-50/50 border-b border-gray-100">
                            <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-48">
                              Recipient
                            </th>
                            {perEmployeePlaceholders.map((p) => (
                              <th key={p.name} className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide">
                                {p.name.replace(/_/g, ' ')}
                              </th>
                            ))}
                            <th className="px-4 py-3 w-12"></th>
                          </tr>
                        </thead>
                        <tbody>
                          {perEmployeeValues.map((pev, empIndex) => {
                            const record = selectedRecords.find(r => r.id === pev.employee_id)
                            const isComplete = pev.values.every(v => v.value.trim() !== '')
                            return (
                              <tr
                                key={pev.employee_id}
                                className={clsx(
                                  'border-b border-gray-50 transition-colors',
                                  isComplete ? 'bg-green-50/30' : 'hover:bg-gray-50/50'
                                )}
                              >
                                <td className="px-4 py-3">
                                  <div className="flex items-center gap-2">
                                    <div className={clsx(
                                      'w-2 h-2 rounded-full flex-shrink-0',
                                      isComplete ? 'bg-green-500' : 'bg-amber-400'
                                    )} />
                                    <span className="font-medium text-gray-900 truncate max-w-[160px]">
                                      {record?.label || pev.employee_id}
                                    </span>
                                  </div>
                                </td>
                                {pev.values.map((v, valIndex) => {
                                  const placeholder = perEmployeePlaceholders.find(p => p.name === v.placeholder_name)
                                  const inputType = placeholder?.inputType || 'text'
                                  const inputClassName = clsx(
                                    'w-full px-3 py-2 border rounded-lg text-sm transition-all',
                                    v.value
                                      ? 'border-green-200 bg-white focus:ring-2 focus:ring-green-500 focus:border-transparent'
                                      : 'border-gray-200 bg-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent'
                                  )
                                  return (
                                    <td key={v.placeholder_name} className="px-4 py-2">
                                      {inputType === 'textarea' ? (
                                        <textarea
                                          value={v.value}
                                          onChange={(e) => {
                                            const newPerEmpValues = [...perEmployeeValues]
                                            newPerEmpValues[empIndex].values[valIndex] = {
                                              ...v,
                                              value: e.target.value,
                                            }
                                            setPerEmployeeValues(newPerEmpValues)
                                          }}
                                          placeholder={`Enter value...`}
                                          rows={2}
                                          className={clsx(inputClassName, 'resize-none')}
                                        />
                                      ) : inputType === 'date' ? (
                                        <input
                                          type="date"
                                          value={v.value}
                                          onChange={(e) => {
                                            const newPerEmpValues = [...perEmployeeValues]
                                            newPerEmpValues[empIndex].values[valIndex] = {
                                              ...v,
                                              value: e.target.value,
                                            }
                                            setPerEmployeeValues(newPerEmpValues)
                                          }}
                                          className={inputClassName}
                                        />
                                      ) : (
                                        <input
                                          type="text"
                                          value={v.value}
                                          onChange={(e) => {
                                            const newPerEmpValues = [...perEmployeeValues]
                                            newPerEmpValues[empIndex].values[valIndex] = {
                                              ...v,
                                              value: e.target.value,
                                            }
                                            setPerEmployeeValues(newPerEmpValues)
                                          }}
                                          placeholder={`Enter value...`}
                                          className={inputClassName}
                                        />
                                      )}
                                    </td>
                                  )
                                })}
                                <td className="px-4 py-3">
                                  {isComplete && (
                                    <div className="w-5 h-5 bg-green-100 rounded-full flex items-center justify-center">
                                      <Check className="w-3 h-3 text-green-600" />
                                    </div>
                                  )}
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Warning for incomplete entries */}
                    {(() => {
                      const incompleteCount = perEmployeeValues.filter(pev =>
                        pev.values.some(v => v.value.trim() === '')
                      ).length
                      if (incompleteCount > 0) {
                        return (
                          <div className="px-5 py-3 bg-amber-50 border-t border-amber-100 flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0" />
                            <span className="text-sm text-amber-700">
                              {incompleteCount} recipient{incompleteCount > 1 ? 's have' : ' has'} incomplete values
                            </span>
                          </div>
                        )
                      }
                      return null
                    })()}
                  </div>
                )}
              </div>
            )}

            {/* Navigation */}
            <div className="mt-8 flex items-center justify-between">
              <button
                onClick={prevStep}
                className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-all"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                onClick={nextStep}
                className={clsx(
                  'flex items-center gap-2 px-6 py-3 font-semibold rounded-xl transition-all',
                  'bg-gray-900 text-white hover:bg-gray-800 shadow-lg'
                )}
              >
                Continue to Preview
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Preview & Generate - Modern Layout */}
        {currentStep === 'generate' && (
          <div className="max-w-5xl mx-auto">
            {/* Header */}
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Preview & Generate</h2>
                <p className="text-gray-500 mt-1">Review your letter before generating</p>
              </div>
              <button
                onClick={prevStep}
                className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-lg transition-all"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Preview Panel - Takes 2 columns */}
              <div className="lg:col-span-2">
                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                  {/* Preview Header */}
                  <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center">
                        <FileText className="w-4 h-4 text-amber-600" />
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-gray-900">Letter Preview</h3>
                        <p className="text-xs text-gray-500">Exactly as it will appear in PDF</p>
                      </div>
                    </div>
                    {/* Record Selector */}
                    {selectedRecords.length > 1 && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-gray-500">Viewing:</span>
                        <select
                          value={previewRecordId || selectedRecords[0]?.id}
                          onChange={(e) => {
                            setPreviewRecordId(e.target.value)
                            previewMutation.mutate(e.target.value)
                          }}
                          className="px-3 py-1.5 bg-white border border-gray-200 rounded-lg text-sm font-medium focus:ring-2 focus:ring-amber-500 focus:border-transparent cursor-pointer"
                        >
                          {selectedRecords.map((record) => (
                            <option key={record.id} value={record.id}>{record.label}</option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Preview Content */}
                  <div className="p-6 bg-gray-100/50 flex justify-center">
                    <div className="relative">
                      {/* Loading state */}
                      {previewMutation.isPending && (
                        <div
                          className="bg-white rounded-lg flex flex-col items-center justify-center"
                          style={{ width: '500px', height: '707px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}
                        >
                          <Loader2 className="w-8 h-8 text-amber-500 animate-spin mb-3" />
                          <p className="text-sm text-gray-500">Generating preview...</p>
                        </div>
                      )}

                      {/* Error state */}
                      {!previewMutation.isPending && pdfPreview && !pdfPreview.success && (
                        <div
                          className="bg-white rounded-lg flex flex-col items-center justify-center p-8"
                          style={{ width: '500px', height: '707px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}
                        >
                          <div className="w-12 h-12 bg-red-50 rounded-full flex items-center justify-center mb-3">
                            <AlertCircle className="w-6 h-6 text-red-400" />
                          </div>
                          <h3 className="text-sm font-semibold text-gray-800 mb-1">Preview Failed</h3>
                          <p className="text-gray-400 text-center text-xs max-w-xs mb-3">
                            {pdfPreview.error || 'Record not found'}
                          </p>
                          <button
                            onClick={() => {
                              if (selectedRecords.length > 0) previewMutation.mutate(selectedRecords[0].id)
                            }}
                            className="text-xs text-amber-600 hover:text-amber-700 font-medium"
                          >
                            Try Again
                          </button>
                        </div>
                      )}

                      {/* Success - Render letter */}
                      {!previewMutation.isPending && pdfPreview && pdfPreview.success && pdfPreview.employee_data && (
                        <div
                          className="bg-white rounded-lg overflow-hidden"
                          style={{
                            width: '500px',
                            height: '707px',
                            boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
                          }}
                        >
                          {/* Scale factor: 500px / 794px (A4 width) ≈ 0.63, height: 1123px * 0.63 ≈ 707px */}
                          <div style={{ transform: 'scale(0.63)', transformOrigin: 'top left', width: '794px', height: '1123px' }}>
                            <LetterRenderer
                              template={template}
                              employeeData={pdfPreview.employee_data}
                              manualValues={[
                                ...globalValues.filter((v) => v.value),
                                ...(perEmployeeValues
                                  .find((pev) => pev.employee_id === (previewRecordId || selectedRecords[0]?.id))
                                  ?.values.filter((v) => v.value) || []),
                              ]}
                              scale={1}
                            />
                          </div>
                        </div>
                      )}

                      {/* Fallback: Show backend-generated image */}
                      {!previewMutation.isPending && pdfPreview && pdfPreview.success && !pdfPreview.employee_data && (pdfPreview.image_base64 || pdfPreview.pdf_base64) && (
                        <div
                          className="bg-white rounded-lg overflow-hidden"
                          style={{
                            width: '500px',
                            boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
                          }}
                        >
                          {pdfPreview.image_base64 ? (
                            <img
                              src={`data:image/png;base64,${pdfPreview.image_base64}`}
                              alt="Letter Preview"
                              className="w-full h-auto block"
                            />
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

                      {/* Initial loading state */}
                      {!previewMutation.isPending && !pdfPreview && (
                        <div
                          className="bg-white rounded-lg flex flex-col items-center justify-center"
                          style={{ width: '500px', height: '707px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}
                        >
                          <Loader2 className="w-6 h-6 text-gray-300 animate-spin mb-2" />
                          <p className="text-gray-400 text-sm">Loading preview...</p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Hidden full-scale renderer for PDF capture */}
              {pdfPreview?.employee_data && template && (
                <div
                  style={{
                    position: 'fixed',
                    left: '-9999px',
                    top: 0,
                    zIndex: -9999,
                    opacity: 0,
                    pointerEvents: 'none',
                  }}
                >
                  <LetterRenderer
                    ref={letterRendererRef}
                    template={template}
                    employeeData={pdfPreview.employee_data}
                    manualValues={[
                      ...globalValues.filter((v) => v.value),
                      ...(perEmployeeValues
                        .find((pev) => pev.employee_id === (previewRecordId || selectedRecords[0]?.id))
                        ?.values.filter((v) => v.value) || []),
                    ]}
                    scale={1}
                  />
                </div>
              )}

              {/* Actions Panel */}
              <div className="lg:col-span-1">
                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden sticky top-24">
                  {/* Summary Header */}
                  <div className="px-5 py-4 border-b border-gray-100 bg-gray-50/50">
                    <h3 className="text-sm font-semibold text-gray-900">Generation Summary</h3>
                  </div>

                  <div className="p-5">
                    {/* Stats */}
                    <div className="space-y-4 mb-6">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-600">Recipients</span>
                        </div>
                        <span className="text-sm font-bold text-gray-900">{selectedRecords.length}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-gray-400" />
                          <span className="text-sm text-gray-600">Output</span>
                        </div>
                        <span className="text-sm font-medium text-gray-700">
                          {selectedRecords.length === 1 ? 'PDF' : 'ZIP'}
                        </span>
                      </div>
                    </div>

                    {/* Recipients List (collapsed for many) */}
                    <div className="mb-6">
                      <div className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Recipients</div>
                      <div className="max-h-32 overflow-y-auto space-y-1">
                        {selectedRecords.slice(0, 5).map((record) => (
                          <div key={record.id} className="flex items-center gap-2 text-sm text-gray-700">
                            <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                            <span className="truncate">{record.label}</span>
                          </div>
                        ))}
                        {selectedRecords.length > 5 && (
                          <div className="text-xs text-gray-400 pl-3.5">
                            +{selectedRecords.length - 5} more
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="space-y-3">
                      {!generationResult ? (
                        <button
                          onClick={() => {
                            if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                              generateFrontendPdf()
                            } else {
                              generateMutation.mutate()
                            }
                          }}
                          disabled={generateMutation.isPending || isGeneratingPdf}
                          className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {generateMutation.isPending || isGeneratingPdf ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Download className="w-4 h-4" />
                              Generate & Download
                            </>
                          )}
                        </button>
                      ) : generationResult.success ? (
                        <>
                          <div className="p-3 bg-green-50 rounded-xl flex items-center gap-2 mb-3">
                            <CheckCircle2 className="w-4 h-4 text-green-500 flex-shrink-0" />
                            <span className="text-sm text-green-700 font-medium">
                              {generationResult.letterCount} letter{generationResult.letterCount > 1 ? 's' : ''} ready!
                            </span>
                          </div>
                          {/* For bulk mode, show download button (backend ZIP) */}
                          {selectedRecords.length > 1 && generationResult.jobId && (
                            <button
                              onClick={() => downloadMutation.mutate(generationResult.jobId!)}
                              disabled={downloadMutation.isPending}
                              className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-green-600 text-white font-semibold rounded-xl hover:bg-green-700 transition-all disabled:opacity-50"
                            >
                              {downloadMutation.isPending ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Downloading...
                                </>
                              ) : (
                                <>
                                  <Download className="w-4 h-4" />
                                  Download ZIP
                                </>
                              )}
                            </button>
                          )}
                          {/* For single mode, PDF was already downloaded via frontend */}
                          {selectedRecords.length === 1 && (
                            <button
                              onClick={() => generateFrontendPdf()}
                              disabled={isGeneratingPdf}
                              className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-green-600 text-white font-semibold rounded-xl hover:bg-green-700 transition-all disabled:opacity-50"
                            >
                              {isGeneratingPdf ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  Generating...
                                </>
                              ) : (
                                <>
                                  <Download className="w-4 h-4" />
                                  Download Again
                                </>
                              )}
                            </button>
                          )}
                        </>
                      ) : (
                        <>
                          <div className="p-3 bg-red-50 rounded-xl flex items-center gap-2 mb-3">
                            <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
                            <span className="text-sm text-red-700">Generation failed</span>
                          </div>
                          <button
                            onClick={() => {
                              setGenerationResult(null)
                              if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                                generateFrontendPdf()
                              } else {
                                generateMutation.mutate()
                              }
                            }}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-all"
                          >
                            <RefreshCw className="w-4 h-4" />
                            Try Again
                          </button>
                        </>
                      )}
                    </div>

                    {/* Secondary Actions */}
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <button
                        onClick={() => {
                          const previewId = previewRecordId || selectedRecords[0]?.id
                          if (previewId) previewMutation.mutate(previewId)
                        }}
                        disabled={previewMutation.isPending}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-lg text-sm font-medium transition-colors"
                      >
                        <RefreshCw className={clsx('w-3.5 h-3.5', previewMutation.isPending && 'animate-spin')} />
                        Refresh Preview
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
