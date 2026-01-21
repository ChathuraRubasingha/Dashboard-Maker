import { useState, useEffect, useRef, useCallback } from 'react'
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
  Copy,
  Globe,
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
    title: 'Fill Values',
    description: 'Enter custom placeholder values',
    icon: Sparkles,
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

  // Manual placeholder values
  const [globalValues, setGlobalValues] = useState<ManualPlaceholderValue[]>([])
  const [perEmployeeValues, setPerEmployeeValues] = useState<PerEmployeeValues[]>([])
  const [validationAttempted, setValidationAttempted] = useState(false)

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
          limit: 50,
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

  const mode = selectedRecords.length === 1 ? 'single' : 'bulk'

  // Generate mutation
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

  // Frontend PDF Generation
  const generateFrontendPdf = useCallback(async () => {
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
      if (exists) return prev.filter((r) => r.id !== record.id)
      return [...prev, record]
    })
  }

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
        // Check all global placeholders are filled
        const allGlobalFilled = globalValues.every(gv => gv.value && gv.value.trim())

        // Check all per-employee placeholders are filled for all selected records
        const allPerEmployeeFilled = perEmployeeValues.every(pev =>
          pev.values.every(v => v.value && v.value.trim())
        )

        return allGlobalFilled && allPerEmployeeFilled

      case 'generate':
        return true

      default:
        return false
    }
  }

  const nextStep = () => {
    // Validate before proceeding
    if (currentStep === 'manual_values' && !canProceed()) {
      setValidationAttempted(true)
      alert('Please fill all required placeholder values before proceeding')
      return
    }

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
        setValidationAttempted(false)  // Reset validation state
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

  const steps: Step[] = manualPlaceholders.length > 0
    ? ['records', 'manual_values', 'generate']
    : ['records', 'generate']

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
                            </span>
                          </div>
                          <button
                            onClick={() => {
                              const newSelections = [...selectedRecords]
                              for (const record of availableRecords) {
                                if (!newSelections.find(r => r.id === record.id)) {
                                  newSelections.push(record)
                                }
                              }
                              setSelectedRecords(newSelections)
                            }}
                            className="text-xs font-bold text-indigo-600 hover:text-indigo-700 hover:bg-indigo-50 px-2.5 py-1.5 rounded-lg transition-all"
                          >
                            Select all
                          </button>
                        </div>
                        {/* Records */}
                        <div className="divide-y divide-slate-50">
                          {availableRecords.map((record) => {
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

        {/* Step 2: Manual Values */}
        {currentStep === 'manual_values' && (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Step Header */}
            <div className="mb-10 text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-gradient-to-br from-violet-500 via-purple-500 to-fuchsia-500 shadow-2xl shadow-purple-500/30 mb-5">
                <Sparkles className="w-10 h-10 text-white" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900 mb-2">Fill Custom Values</h2>
              <p className="text-slate-600 text-lg">Complete the information below to personalize your letters</p>
            </div>

            <div className="max-w-4xl mx-auto space-y-6">
              {/* Progress Indicator */}
              <div className="bg-gradient-to-r from-violet-50 via-purple-50 to-fuchsia-50 rounded-2xl p-6 border border-purple-100 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-3">
                    {canProceed() ? (
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-green-400 to-emerald-500 flex items-center justify-center shadow-lg shadow-green-500/25">
                        <CheckCircle2 className="w-7 h-7 text-white" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg shadow-amber-500/25">
                        <AlertCircle className="w-7 h-7 text-white" />
                      </div>
                    )}
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">
                        {canProceed() ? 'All Set!' : 'Complete Required Fields'}
                      </h3>
                      <p className="text-sm text-slate-600">
                        {(() => {
                          const totalGlobal = globalValues.length
                          const filledGlobal = globalValues.filter(v => v.value?.trim()).length
                          const totalPerEmp = perEmployeeValues.reduce((sum, pev) => sum + pev.values.length, 0)
                          const filledPerEmp = perEmployeeValues.reduce(
                            (sum, pev) => sum + pev.values.filter(v => v.value?.trim()).length,
                            0
                          )
                          const total = totalGlobal + totalPerEmp
                          const filled = filledGlobal + filledPerEmp
                          return canProceed()
                            ? `All ${total} fields completed successfully`
                            : `${filled} of ${total} fields completed`
                        })()}
                      </p>
                    </div>
                  </div>
                  {!canProceed() && (
                    <div className="text-right">
                      <div className="text-3xl font-bold text-slate-900">
                        {(() => {
                          const totalGlobal = globalValues.length
                          const filledGlobal = globalValues.filter(v => v.value?.trim()).length
                          const totalPerEmp = perEmployeeValues.reduce((sum, pev) => sum + pev.values.length, 0)
                          const filledPerEmp = perEmployeeValues.reduce(
                            (sum, pev) => sum + pev.values.filter(v => v.value?.trim()).length,
                            0
                          )
                          const total = totalGlobal + totalPerEmp
                          const filled = filledGlobal + filledPerEmp
                          return Math.round((filled / total) * 100)
                        })()}%
                      </div>
                      <p className="text-xs text-slate-500 font-medium">Complete</p>
                    </div>
                  )}
                </div>
                {!canProceed() && (
                  <div className="mt-4">
                    <div className="h-3 bg-white rounded-full overflow-hidden shadow-inner">
                      <div
                        className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-500 rounded-full"
                        style={{
                          width: `${(() => {
                            const totalGlobal = globalValues.length
                            const filledGlobal = globalValues.filter(v => v.value?.trim()).length
                            const totalPerEmp = perEmployeeValues.reduce((sum, pev) => sum + pev.values.length, 0)
                            const filledPerEmp = perEmployeeValues.reduce(
                              (sum, pev) => sum + pev.values.filter(v => v.value?.trim()).length,
                              0
                            )
                            const total = totalGlobal + totalPerEmp
                            const filled = filledGlobal + filledPerEmp
                            return Math.round((filled / total) * 100)
                          })()}%`
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Global Values */}
              {globalPlaceholders.length > 0 && (
                <div className="bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
                  <div className="px-8 py-6 bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600">
                    <div className="flex items-center gap-4">
                      <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center ring-4 ring-white/30">
                        <Globe className="w-7 h-7 text-white" />
                      </div>
                      <div className="flex-1">
                        <h3 className="text-lg font-bold text-white mb-1">Global Values</h3>
                        <p className="text-sm text-amber-50">Same value for all {selectedRecords.length} recipient{selectedRecords.length > 1 ? 's' : ''}</p>
                      </div>
                      <div className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl">
                        <div className="text-2xl font-bold text-white">{globalValues.length}</div>
                        <div className="text-xs text-amber-50 font-medium">Field{globalValues.length !== 1 ? 's' : ''}</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-8 space-y-6 bg-gradient-to-b from-slate-50/50 to-white">
                    {globalValues.map((gv, index) => {
                      const placeholder = globalPlaceholders.find(p => p.name === gv.placeholder_name)
                      const inputType = placeholder?.inputType || 'text'
                      const isFilled = gv.value?.trim()
                      return (
                        <div key={gv.placeholder_name} className="group">
                          <label className="flex items-center justify-between mb-3">
                            <span className="text-base font-bold text-slate-800 flex items-center gap-2">
                              <div className={clsx(
                                "w-2 h-2 rounded-full transition-all",
                                isFilled ? "bg-green-500" : "bg-slate-300 group-hover:bg-amber-400"
                              )} />
                              {gv.placeholder_name.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                            </span>
                            <code className="text-xs px-2.5 py-1 bg-amber-100 text-amber-700 rounded-lg font-mono font-semibold">
                              @{gv.placeholder_name}
                            </code>
                          </label>
                          {inputType === 'textarea' ? (
                            <textarea
                              value={gv.value}
                              onChange={(e) => {
                                const newValues = [...globalValues]
                                newValues[index] = { ...gv, value: e.target.value }
                                setGlobalValues(newValues)
                              }}
                              placeholder={`Enter ${gv.placeholder_name.replace(/_/g, ' ')}...`}
                              rows={4}
                              className={clsx(
                                "w-full px-5 py-4 rounded-2xl text-base transition-all resize-none font-medium shadow-sm",
                                validationAttempted && !gv.value?.trim()
                                  ? "bg-red-50 border-2 border-red-400 focus:ring-4 focus:ring-red-500/20 focus:border-red-500 placeholder:text-red-300"
                                  : "bg-white border-2 border-slate-200 focus:ring-4 focus:ring-amber-500/20 focus:border-amber-500 hover:border-amber-300 placeholder:text-slate-400"
                              )}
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
                              className={clsx(
                                "w-full px-5 py-4 rounded-2xl text-base transition-all font-medium shadow-sm",
                                validationAttempted && !gv.value?.trim()
                                  ? "bg-red-50 border-2 border-red-400 focus:ring-4 focus:ring-red-500/20 focus:border-red-500"
                                  : "bg-white border-2 border-slate-200 focus:ring-4 focus:ring-amber-500/20 focus:border-amber-500 hover:border-amber-300"
                              )}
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
                              className={clsx(
                                "w-full px-5 py-4 rounded-2xl text-base transition-all font-medium shadow-sm",
                                validationAttempted && !gv.value?.trim()
                                  ? "bg-red-50 border-2 border-red-400 focus:ring-4 focus:ring-red-500/20 focus:border-red-500 placeholder:text-red-300"
                                  : "bg-white border-2 border-slate-200 focus:ring-4 focus:ring-amber-500/20 focus:border-amber-500 hover:border-amber-300 placeholder:text-slate-400"
                              )}
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Per-Employee Values */}
              {perEmployeePlaceholders.length > 0 && (
                <div className="bg-white rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
                  <div className="px-8 py-6 bg-gradient-to-r from-indigo-500 via-purple-500 to-indigo-600">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center ring-4 ring-white/30">
                          <Users className="w-7 h-7 text-white" />
                        </div>
                        <div className="flex-1">
                          <h3 className="text-lg font-bold text-white mb-1">Per-Recipient Values</h3>
                          <p className="text-sm text-indigo-50">Customize for each individual recipient</p>
                        </div>
                      </div>
                      <div className="px-4 py-2 bg-white/20 backdrop-blur-sm rounded-xl">
                        <div className="text-2xl font-bold text-white">{selectedRecords.length}</div>
                        <div className="text-xs text-indigo-50 font-medium">Recipient{selectedRecords.length !== 1 ? 's' : ''}</div>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between">
                      {perEmployeeValues.length > 1 && perEmployeeValues[0]?.values.some(v => v.value) && (
                        <button
                          onClick={() => {
                            const firstRowValues = perEmployeeValues[0].values
                            setPerEmployeeValues(perEmployeeValues.map(pev => ({
                              ...pev,
                              values: pev.values.map((v, i) => ({
                                ...v,
                                value: firstRowValues[i]?.value || v.value
                              }))
                            })))
                          }}
                          className="flex items-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-white/20 backdrop-blur-sm border-2 border-white/30 rounded-xl hover:bg-white/30 transition-all shadow-lg"
                        >
                          <Copy className="w-4 h-4" />
                          Copy First Row to All
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-100">
                          <th className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wide w-48">
                            Recipient
                          </th>
                          {perEmployeePlaceholders.map((p) => (
                            <th key={p.name} className="px-4 py-3 text-left text-xs font-bold text-slate-500 uppercase tracking-wide min-w-[180px]">
                              {p.name.replace(/_/g, ' ')}
                            </th>
                          ))}
                          <th className="px-4 py-3 w-16"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {perEmployeeValues.map((pev, empIndex) => {
                          const record = selectedRecords.find(r => r.id === pev.employee_id)
                          const isComplete = pev.values.every(v => v.value.trim() !== '')
                          return (
                            <tr
                              key={pev.employee_id}
                              className={clsx(
                                'transition-colors',
                                isComplete ? 'bg-emerald-50/50' : 'hover:bg-slate-50'
                              )}
                            >
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-500 flex items-center justify-center text-[10px] font-bold text-white flex-shrink-0">
                                    {empIndex + 1}
                                  </span>
                                  <span className="font-medium text-slate-700 truncate max-w-[140px]">
                                    {record?.label || pev.employee_id}
                                  </span>
                                </div>
                              </td>
                              {pev.values.map((v, valIndex) => {
                                const placeholder = perEmployeePlaceholders.find(p => p.name === v.placeholder_name)
                                const inputType = placeholder?.inputType || 'text'
                                return (
                                  <td key={v.placeholder_name} className="px-4 py-2">
                                    {inputType === 'textarea' ? (
                                      <textarea
                                        value={v.value}
                                        onChange={(e) => {
                                          const newPerEmpValues = [...perEmployeeValues]
                                          newPerEmpValues[empIndex].values[valIndex] = { ...v, value: e.target.value }
                                          setPerEmployeeValues(newPerEmpValues)
                                        }}
                                        placeholder="Enter value..."
                                        rows={2}
                                        className={clsx(
                                          'w-full px-3 py-2 rounded-lg text-sm transition-all resize-none',
                                          validationAttempted && !v.value?.trim()
                                            ? 'border-2 border-red-300 bg-red-50 focus:ring-2 focus:ring-red-500 focus:border-red-500'
                                            : v.value
                                            ? 'border border-emerald-200 bg-emerald-50/50 focus:ring-2 focus:ring-emerald-500 focus:border-transparent'
                                            : 'border border-slate-200 bg-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent'
                                        )}
                                      />
                                    ) : inputType === 'date' ? (
                                      <input
                                        type="date"
                                        value={v.value}
                                        onChange={(e) => {
                                          const newPerEmpValues = [...perEmployeeValues]
                                          newPerEmpValues[empIndex].values[valIndex] = { ...v, value: e.target.value }
                                          setPerEmployeeValues(newPerEmpValues)
                                        }}
                                        className={clsx(
                                          'w-full px-3 py-2 rounded-lg text-sm transition-all',
                                          validationAttempted && !v.value?.trim()
                                            ? 'border-2 border-red-300 bg-red-50 focus:ring-2 focus:ring-red-500 focus:border-red-500'
                                            : v.value
                                            ? 'border border-emerald-200 bg-emerald-50/50 focus:ring-2 focus:ring-emerald-500 focus:border-transparent'
                                            : 'border border-slate-200 bg-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent'
                                        )}
                                      />
                                    ) : (
                                      <input
                                        type="text"
                                        value={v.value}
                                        onChange={(e) => {
                                          const newPerEmpValues = [...perEmployeeValues]
                                          newPerEmpValues[empIndex].values[valIndex] = { ...v, value: e.target.value }
                                          setPerEmployeeValues(newPerEmpValues)
                                        }}
                                        placeholder="Enter value..."
                                        className={clsx(
                                          'w-full px-3 py-2 rounded-lg text-sm transition-all',
                                          validationAttempted && !v.value?.trim()
                                            ? 'border-2 border-red-300 bg-red-50 focus:ring-2 focus:ring-red-500 focus:border-red-500'
                                            : v.value
                                            ? 'border border-emerald-200 bg-emerald-50/50 focus:ring-2 focus:ring-emerald-500 focus:border-transparent'
                                            : 'border border-slate-200 bg-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent'
                                        )}
                                      />
                                    )}
                                  </td>
                                )
                              })}
                              <td className="px-4 py-3">
                                {isComplete && (
                                  <div className="w-6 h-6 bg-emerald-100 rounded-full flex items-center justify-center">
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  </div>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {manualPlaceholders.length === 0 && (
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center">
                  <div className="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                    <Check className="w-8 h-8 text-emerald-500" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 mb-2">No Manual Values Required</h3>
                  <p className="text-slate-500">All placeholders are mapped to database fields.</p>
                </div>
              )}
            </div>

            {/* Navigation */}
            <div className="mt-8 flex items-center justify-between max-w-3xl mx-auto">
              <button
                onClick={prevStep}
                className="flex items-center gap-2 px-4 py-2.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all font-medium"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <button
                onClick={nextStep}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-violet-500 to-purple-500 text-white font-semibold rounded-xl hover:from-violet-600 hover:to-purple-600 shadow-lg shadow-violet-500/25 transition-all"
              >
                Continue to Preview
                <ArrowRight className="w-4 h-4" />
              </button>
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
                              manualValues={[
                                ...globalValues.filter((v) => v.value),
                                ...(perEmployeeValues.find((pev) => pev.employee_id === (previewRecordId || selectedRecords[0]?.id))?.values.filter((v) => v.value) || []),
                              ]}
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
                    manualValues={[
                      ...globalValues.filter((v) => v.value),
                      ...(perEmployeeValues.find((pev) => pev.employee_id === (previewRecordId || selectedRecords[0]?.id))?.values.filter((v) => v.value) || []),
                    ]}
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
                        <button
                          onClick={() => {
                            if (selectedRecords.length === 1 && pdfPreview?.employee_data) {
                              generateFrontendPdf()
                            } else {
                              generateMutation.mutate()
                            }
                          }}
                          disabled={generateMutation.isPending || isGeneratingPdf}
                          className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {generateMutation.isPending || isGeneratingPdf ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Download className="w-5 h-5" />
                              Generate & Download
                            </>
                          )}
                        </button>
                      ) : generationResult.success ? (
                        <>
                          <div className="p-4 bg-emerald-50 rounded-xl flex items-center gap-3 mb-3">
                            <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center flex-shrink-0">
                              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-emerald-800">Success!</p>
                              <p className="text-xs text-emerald-600">{generationResult.letterCount} letter{generationResult.letterCount > 1 ? 's' : ''} ready</p>
                            </div>
                          </div>
                          {selectedRecords.length > 1 && generationResult.jobId && (
                            <button
                              onClick={() => downloadMutation.mutate(generationResult.jobId!)}
                              disabled={downloadMutation.isPending}
                              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50"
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
                              className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 shadow-lg shadow-emerald-500/25 transition-all disabled:opacity-50"
                            >
                              {isGeneratingPdf ? (
                                <>
                                  <Loader2 className="w-5 h-5 animate-spin" />
                                  Generating...
                                </>
                              ) : (
                                <>
                                  <Download className="w-5 h-5" />
                                  Download Again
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
                                generateFrontendPdf()
                              } else {
                                generateMutation.mutate()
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
