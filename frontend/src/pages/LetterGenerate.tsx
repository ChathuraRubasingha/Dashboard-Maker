import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  ArrowLeft,
  Loader2,
  User,
  Users,
  FileText,
  Download,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Database,
  Sparkles,
  FileDown,
  Zap,
  Target,
  Settings2,
  Check,
  X,
  Eye,
  RefreshCw,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import { metabaseService } from '../services/metabaseService'
import type { ManualPlaceholderValue, PerEmployeeValues, LetterPdfPreviewResponse } from '../types'

type Step = 'mode' | 'employees' | 'manual_values' | 'generate'

const STEPS: { id: Step; label: string; icon: any }[] = [
  { id: 'mode', label: 'Mode', icon: Target },
  { id: 'employees', label: 'Records', icon: Database },
  { id: 'manual_values', label: 'Values', icon: Settings2 },
  { id: 'generate', label: 'Generate', icon: Zap },
]

export default function LetterGenerate() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  // Wizard state
  const [currentStep, setCurrentStep] = useState<Step>('mode')
  const [mode, setMode] = useState<'single' | 'bulk'>('single')
  const [employeeId, setEmployeeId] = useState('')
  const [employeeIds, setEmployeeIds] = useState<string[]>([])
  const [bulkInput, setBulkInput] = useState('')
  const [idColumn, setIdColumn] = useState('id')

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
  const [previewEmployeeId, setPreviewEmployeeId] = useState<string | null>(null)

  // All database columns for ID selection
  const [allColumns, setAllColumns] = useState<{ name: string; table: string }[]>([])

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

  // Generate mutation
  const generateMutation = useMutation({
    mutationFn: () =>
      letterService.generateLetters({
        template_id: Number(id),
        mode,
        employee_id: mode === 'single' ? employeeId : undefined,
        employee_ids: mode === 'bulk' ? employeeIds : undefined,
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
      setCurrentStep('complete')
    },
    onError: (error: any) => {
      setGenerationResult({
        success: false,
        message: error.response?.data?.detail || 'Failed to generate letters',
        letterCount: 0,
      })
      setCurrentStep('complete')
    },
  })

  // Download mutation
  const downloadMutation = useMutation({
    mutationFn: (jobId: string) => letterService.downloadGeneratedLetters(jobId),
    onSuccess: (blob) => {
      const filename =
        mode === 'single'
          ? `letter_${employeeId}.pdf`
          : `letters_bulk_${new Date().toISOString().split('T')[0]}.zip`
      letterService.downloadFile(blob, filename)
    },
  })

  // PDF Preview mutation
  const previewMutation = useMutation({
    mutationFn: (empId: string) =>
      letterService.previewLetterPdf({
        template_id: Number(id),
        employee_id: empId,
        id_column: idColumn,
        global_values: globalValues.filter((v) => v.value),
        per_employee_values: perEmployeeValues
          .find((pev) => pev.employee_id === empId)
          ?.values.filter((v) => v.value),
      }),
    onSuccess: (result, empId) => {
      setPdfPreview(result)
      setPreviewEmployeeId(empId)
    },
  })

  // Parse bulk input
  const parseBulkInput = () => {
    const ids = bulkInput
      .split(/[\n,;]+/)
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
    setEmployeeIds(ids)

    const perEmpPlaceholders = template?.placeholders.filter(
      (p) => p.type === 'manual' && p.scope === 'per_employee'
    )
    if (perEmpPlaceholders && perEmpPlaceholders.length > 0) {
      setPerEmployeeValues(
        ids.map((empId) => ({
          employee_id: empId,
          values: perEmpPlaceholders.map((p) => ({ placeholder_name: p.name, value: '' })),
        }))
      )
    }
  }

  const manualPlaceholders = template?.placeholders.filter((p) => p.type === 'manual') || []
  const globalPlaceholders = manualPlaceholders.filter((p) => p.scope === 'global')
  const perEmployeePlaceholders = manualPlaceholders.filter((p) => p.scope === 'per_employee')

  const canProceed = () => {
    switch (currentStep) {
      case 'mode':
        return true
      case 'employees':
        return mode === 'single' ? employeeId.trim().length > 0 : employeeIds.length > 0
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
      case 'mode':
        setCurrentStep('employees')
        break
      case 'employees':
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setCurrentStep('generate')
        }
        break
      case 'manual_values':
        setCurrentStep('generate')
        break
    }
  }

  const prevStep = () => {
    switch (currentStep) {
      case 'employees':
        setCurrentStep('mode')
        break
      case 'manual_values':
        setCurrentStep('employees')
        break
      case 'generate':
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setCurrentStep('employees')
        }
        break
    }
  }

  const getStepIndex = (step: Step) => STEPS.findIndex((s) => s.id === step)
  const currentStepIndex = getStepIndex(currentStep)

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center">
        <div className="text-center">
          <div className="relative inline-block">
            <div className="w-16 h-16 rounded-full border-4 border-blue-100" />
            <div className="absolute inset-0 w-16 h-16 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
          </div>
          <p className="mt-4 text-gray-500">Loading template...</p>
        </div>
      </div>
    )
  }

  if (!template) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 bg-red-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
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
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30 flex items-center justify-center">
        <div className="text-center max-w-md">
          <div className="w-20 h-20 bg-amber-100 rounded-2xl flex items-center justify-center mx-auto mb-6">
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
              className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 transition-colors"
            >
              Edit Template
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50/30">
      {/* Header */}
      <header className="bg-white/80 backdrop-blur-xl border-b border-gray-200/50 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(`/letters/${id}`)}
              className="p-2.5 hover:bg-gray-100 rounded-xl transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div className="flex-1">
              <h1 className="text-xl font-bold text-gray-900">Generate Letters</h1>
              <p className="text-sm text-gray-500">{template.name}</p>
            </div>
            <div className="flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-sm font-medium">
              <FileText className="w-4 h-4" />
              {template.data_source_type === 'visualization' ? 'Visualization' : 'Table'} Source
            </div>
          </div>
        </div>
      </header>

      {/* Progress Steps */}
      {currentStep !== 'complete' && (
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between">
            {STEPS.map((step, index) => {
              const isHidden = step.id === 'manual_values' && manualPlaceholders.length === 0
              if (isHidden) return null

              const isActive = currentStep === step.id
              const isPast = currentStepIndex > index
              const StepIcon = step.icon

              return (
                <div key={step.id} className="flex items-center flex-1 last:flex-none">
                  <div className="flex items-center gap-3">
                    <div
                      className={clsx(
                        'w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300',
                        isActive &&
                          'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-lg shadow-blue-500/30',
                        isPast && 'bg-green-100 text-green-600',
                        !isActive && !isPast && 'bg-gray-100 text-gray-400'
                      )}
                    >
                      {isPast ? <Check className="w-5 h-5" /> : <StepIcon className="w-5 h-5" />}
                    </div>
                    <div className="hidden sm:block">
                      <p
                        className={clsx(
                          'font-semibold transition-colors',
                          isActive && 'text-blue-600',
                          isPast && 'text-green-600',
                          !isActive && !isPast && 'text-gray-400'
                        )}
                      >
                        {step.label}
                      </p>
                    </div>
                  </div>
                  {index < STEPS.length - 1 &&
                    !(step.id === 'manual_values' && manualPlaceholders.length === 0) && (
                      <div className="flex-1 mx-4">
                        <div
                          className={clsx(
                            'h-1 rounded-full transition-colors',
                            isPast ? 'bg-green-200' : 'bg-gray-200'
                          )}
                        />
                      </div>
                    )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Step Content */}
      <div className="max-w-5xl mx-auto px-6 pb-8">
        <div className="bg-white rounded-3xl shadow-xl shadow-gray-200/50 border border-gray-100 overflow-hidden">
          {/* Step 1: Mode Selection */}
          {currentStep === 'mode' && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-full text-sm font-medium mb-4">
                  <Target className="w-4 h-4" />
                  Step 1 of {manualPlaceholders.length > 0 ? 4 : 3}
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Select Generation Mode</h2>
                <p className="text-gray-500 mt-2">
                  Choose how many letters you want to generate
                </p>
              </div>

              <div className="grid md:grid-cols-2 gap-6 max-w-2xl mx-auto">
                <button
                  onClick={() => setMode('single')}
                  className={clsx(
                    'relative p-8 rounded-2xl border-2 transition-all text-left group',
                    mode === 'single'
                      ? 'border-blue-500 bg-gradient-to-br from-blue-50 to-indigo-50 shadow-lg shadow-blue-500/10'
                      : 'border-gray-200 hover:border-blue-300 hover:shadow-md'
                  )}
                >
                  {mode === 'single' && (
                    <div className="absolute top-4 right-4 w-6 h-6 bg-blue-500 rounded-full flex items-center justify-center">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  )}
                  <div
                    className={clsx(
                      'w-16 h-16 rounded-2xl flex items-center justify-center mb-4 transition-all',
                      mode === 'single'
                        ? 'bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg shadow-blue-500/30'
                        : 'bg-blue-100 group-hover:bg-blue-200'
                    )}
                  >
                    <User
                      className={clsx(
                        'w-8 h-8',
                        mode === 'single' ? 'text-white' : 'text-blue-600'
                      )}
                    />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Single Letter</h3>
                  <p className="text-gray-500">
                    Generate a personalized letter for one specific record
                  </p>
                </button>

                <button
                  onClick={() => setMode('bulk')}
                  className={clsx(
                    'relative p-8 rounded-2xl border-2 transition-all text-left group',
                    mode === 'bulk'
                      ? 'border-indigo-500 bg-gradient-to-br from-indigo-50 to-purple-50 shadow-lg shadow-indigo-500/10'
                      : 'border-gray-200 hover:border-indigo-300 hover:shadow-md'
                  )}
                >
                  {mode === 'bulk' && (
                    <div className="absolute top-4 right-4 w-6 h-6 bg-indigo-500 rounded-full flex items-center justify-center">
                      <Check className="w-4 h-4 text-white" />
                    </div>
                  )}
                  <div
                    className={clsx(
                      'w-16 h-16 rounded-2xl flex items-center justify-center mb-4 transition-all',
                      mode === 'bulk'
                        ? 'bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/30'
                        : 'bg-indigo-100 group-hover:bg-indigo-200'
                    )}
                  >
                    <Users
                      className={clsx(
                        'w-8 h-8',
                        mode === 'bulk' ? 'text-white' : 'text-indigo-600'
                      )}
                    />
                  </div>
                  <h3 className="text-xl font-bold text-gray-900 mb-2">Bulk Generation</h3>
                  <p className="text-gray-500">
                    Generate letters for multiple records at once
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Record Selection */}
          {currentStep === 'employees' && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-full text-sm font-medium mb-4">
                  <Database className="w-4 h-4" />
                  Step 2 of {manualPlaceholders.length > 0 ? 4 : 3}
                </div>
                <h2 className="text-2xl font-bold text-gray-900">
                  {mode === 'single' ? 'Enter Record ID' : 'Enter Record IDs'}
                </h2>
                <p className="text-gray-500 mt-2">
                  Specify which records to generate letters for
                </p>
              </div>

              <div className="max-w-xl mx-auto space-y-6">
                {/* ID Column Selection */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    ID Column
                  </label>
                  <div className="relative">
                    <Database className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                    <select
                      value={idColumn}
                      onChange={(e) => setIdColumn(e.target.value)}
                      className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 appearance-none cursor-pointer font-medium"
                    >
                      {allColumns.length > 0 ? (
                        allColumns.map((col) => (
                          <option key={`${col.table}.${col.name}`} value={col.name}>
                            {col.name} ({col.table})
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
                  </div>
                  <p className="mt-2 text-sm text-gray-500">
                    Select the column that uniquely identifies each record
                  </p>
                </div>

                {/* ID Input */}
                {mode === 'single' ? (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Record ID
                    </label>
                    <input
                      type="text"
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="Enter the ID value..."
                      className="w-full px-4 py-3.5 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 text-lg font-medium placeholder:text-gray-400 placeholder:font-normal"
                      autoFocus
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Record IDs
                    </label>
                    <textarea
                      value={bulkInput}
                      onChange={(e) => setBulkInput(e.target.value)}
                      onBlur={parseBulkInput}
                      placeholder="Enter IDs (one per line or comma-separated)&#10;E001&#10;E002&#10;E003"
                      rows={6}
                      className="w-full px-4 py-3.5 bg-gray-50 border-0 rounded-xl focus:ring-2 focus:ring-blue-500 font-mono text-sm placeholder:text-gray-400 placeholder:font-sans"
                      autoFocus
                    />
                    {employeeIds.length > 0 && (
                      <div className="mt-3 flex items-center gap-2 text-sm">
                        <div className="px-3 py-1.5 bg-green-100 text-green-700 rounded-lg font-medium">
                          {employeeIds.length} record{employeeIds.length > 1 ? 's' : ''} detected
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 3: Manual Values */}
          {currentStep === 'manual_values' && (
            <div className="p-8">
              <div className="text-center mb-8">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-full text-sm font-medium mb-4">
                  <Settings2 className="w-4 h-4" />
                  Step 3 of 4
                </div>
                <h2 className="text-2xl font-bold text-gray-900">Fill Manual Values</h2>
                <p className="text-gray-500 mt-2">
                  Enter values for placeholders that aren't from the database
                </p>
              </div>

              <div className="max-w-2xl mx-auto">
                {globalPlaceholders.length > 0 && (
                  <div className="mb-8">
                    <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-500" />
                      Global Values
                      <span className="text-xs font-normal text-gray-400">
                        (same for all letters)
                      </span>
                    </h3>
                    <div className="space-y-4">
                      {globalValues.map((gv, index) => (
                        <div
                          key={gv.placeholder_name}
                          className="flex items-center gap-4 p-4 bg-gray-50 rounded-xl"
                        >
                          <div className="px-3 py-1.5 bg-blue-100 text-blue-700 rounded-lg text-sm font-mono">
                            @{'{'}
                            {gv.placeholder_name}
                            {'}'}
                          </div>
                          <input
                            type="text"
                            value={gv.value}
                            onChange={(e) => {
                              const newValues = [...globalValues]
                              newValues[index] = { ...gv, value: e.target.value }
                              setGlobalValues(newValues)
                            }}
                            placeholder={`Enter value...`}
                            className="flex-1 px-4 py-2.5 bg-white border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {perEmployeePlaceholders.length > 0 && mode === 'bulk' && (
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-4 flex items-center gap-2">
                      <Users className="w-4 h-4 text-indigo-500" />
                      Per-Record Values
                    </h3>
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="bg-gray-50">
                            <th className="px-4 py-3 text-left font-semibold text-gray-600">
                              Record ID
                            </th>
                            {perEmployeePlaceholders.map((p) => (
                              <th
                                key={p.name}
                                className="px-4 py-3 text-left font-semibold text-gray-600"
                              >
                                @{'{'}
                                {p.name}
                                {'}'}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {perEmployeeValues.map((pev, empIndex) => (
                            <tr key={pev.employee_id} className="border-t border-gray-100">
                              <td className="px-4 py-3 font-mono text-gray-900 bg-gray-50">
                                {pev.employee_id}
                              </td>
                              {pev.values.map((v, valIndex) => (
                                <td key={v.placeholder_name} className="px-4 py-3">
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
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                                  />
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {manualPlaceholders.length === 0 && (
                  <div className="text-center py-12">
                    <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                      <Check className="w-8 h-8 text-gray-400" />
                    </div>
                    <p className="text-gray-500">No manual values required.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Step 4: Generate & Download */}
          {currentStep === 'generate' && (
            <div className="p-6 lg:p-8">
              {/* Compact Summary Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 mb-6 pb-6 border-b border-gray-100">
                <div className="flex items-center gap-6">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
                      <FileText className="w-4 h-4 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Template</p>
                      <p className="font-semibold text-gray-900 text-sm">{template.name}</p>
                    </div>
                  </div>
                  <div className="h-8 w-px bg-gray-200 hidden sm:block" />
                  <div className="flex items-center gap-2">
                    <div className={clsx(
                      'w-8 h-8 rounded-lg flex items-center justify-center',
                      mode === 'single' ? 'bg-green-100' : 'bg-indigo-100'
                    )}>
                      {mode === 'single' ? (
                        <User className="w-4 h-4 text-green-600" />
                      ) : (
                        <Users className="w-4 h-4 text-indigo-600" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">{mode === 'single' ? 'Record' : 'Records'}</p>
                      <p className="font-semibold text-gray-900 text-sm">
                        {mode === 'single' ? employeeId : `${employeeIds.length} selected`}
                      </p>
                    </div>
                  </div>
                  <div className="h-8 w-px bg-gray-200 hidden sm:block" />
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center">
                      <FileDown className="w-4 h-4 text-amber-600" />
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Output</p>
                      <p className="font-semibold text-gray-900 text-sm">
                        {mode === 'single' ? 'PDF' : 'ZIP'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Preview Controls */}
                <div className="flex items-center gap-3">
                  {mode === 'bulk' && (
                    <select
                      value={previewEmployeeId || ''}
                      onChange={(e) => {
                        if (e.target.value) {
                          previewMutation.mutate(e.target.value)
                        }
                      }}
                      className="text-sm px-3 py-2 border border-gray-200 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    >
                      <option value="">Preview record...</option>
                      {employeeIds.map((empId) => (
                        <option key={empId} value={empId}>
                          {empId}
                        </option>
                      ))}
                    </select>
                  )}
                  <button
                    onClick={() => {
                      const previewId = mode === 'single' ? employeeId : (previewEmployeeId || employeeIds[0])
                      if (previewId) {
                        previewMutation.mutate(previewId)
                      }
                    }}
                    disabled={previewMutation.isPending}
                    className="flex items-center gap-2 px-4 py-2 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
                  >
                    {previewMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                    {pdfPreview ? 'Refresh Preview' : 'Preview'}
                  </button>
                </div>
              </div>

              {/* Main Content - Preview + Actions */}
              <div className="grid lg:grid-cols-3 gap-6">
                {/* PDF Preview - Takes 2 columns */}
                <div className="lg:col-span-2 bg-gray-900 rounded-2xl overflow-hidden shadow-xl">
                  {/* Preview Header */}
                  <div className="px-4 py-3 bg-gray-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1.5">
                        <div className="w-3 h-3 rounded-full bg-red-500" />
                        <div className="w-3 h-3 rounded-full bg-yellow-500" />
                        <div className="w-3 h-3 rounded-full bg-green-500" />
                      </div>
                      <span className="text-gray-400 text-sm font-medium">
                        {pdfPreview && previewEmployeeId
                          ? `letter_${previewEmployeeId}.pdf`
                          : 'Letter Preview'
                        }
                      </span>
                    </div>
                    {pdfPreview && pdfPreview.success && (
                      <div className="flex items-center gap-2 text-green-400 text-xs">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ready
                      </div>
                    )}
                  </div>

                  {/* PDF Viewer */}
                  <div className="h-[550px] bg-gray-100">
                    {!pdfPreview && !previewMutation.isPending && (
                      <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
                        <div className="text-center max-w-sm px-6">
                          <div className="w-16 h-16 bg-white rounded-2xl shadow-lg flex items-center justify-center mx-auto mb-5">
                            <Eye className="w-8 h-8 text-gray-300" />
                          </div>
                          <h3 className="text-base font-semibold text-gray-700 mb-2">Preview Available</h3>
                          <p className="text-gray-500 text-sm mb-5">
                            Click "Preview" to see how your letter will look before generating.
                          </p>
                          <button
                            onClick={() => {
                              const previewId = mode === 'single' ? employeeId : employeeIds[0]
                              if (previewId) {
                                previewMutation.mutate(previewId)
                              }
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-gray-200 text-gray-700 font-medium rounded-lg hover:bg-gray-300 transition-colors"
                          >
                            <Eye className="w-4 h-4" />
                            Load Preview
                          </button>
                        </div>
                      </div>
                    )}

                    {previewMutation.isPending && (
                      <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-gray-50 to-gray-100">
                        <div className="relative">
                          <div className="w-12 h-12 rounded-full border-4 border-blue-100" />
                          <div className="absolute inset-0 w-12 h-12 rounded-full border-4 border-blue-500 border-t-transparent animate-spin" />
                        </div>
                        <p className="mt-4 text-gray-600 font-medium text-sm">Generating preview...</p>
                      </div>
                    )}

                    {pdfPreview && !pdfPreview.success && (
                      <div className="h-full flex flex-col items-center justify-center bg-gradient-to-b from-red-50 to-gray-100 p-6">
                        <div className="w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center mb-3">
                          <AlertCircle className="w-6 h-6 text-red-500" />
                        </div>
                        <h3 className="text-base font-semibold text-gray-900 mb-1">Preview Failed</h3>
                        <p className="text-gray-500 text-sm text-center max-w-xs mb-4">
                          {pdfPreview.error || 'Unable to generate preview.'}
                        </p>
                        <button
                          onClick={() => {
                            const previewId = mode === 'single' ? employeeId : employeeIds[0]
                            if (previewId) previewMutation.mutate(previewId)
                          }}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-red-100 text-red-600 font-medium rounded-lg hover:bg-red-200 transition-colors"
                        >
                          <RefreshCw className="w-4 h-4" />
                          Retry
                        </button>
                      </div>
                    )}

                    {pdfPreview && pdfPreview.success && pdfPreview.pdf_base64 && (
                      <iframe
                        src={`data:application/pdf;base64,${pdfPreview.pdf_base64}`}
                        className="w-full h-full"
                        title="Letter Preview"
                      />
                    )}
                  </div>
                </div>

                {/* Action Panel - 1 column */}
                <div className="space-y-4">
                  {/* Generate & Download Card */}
                  <div className={clsx(
                    'rounded-2xl p-6 border transition-all',
                    generationResult?.success
                      ? 'bg-gradient-to-br from-green-50 to-emerald-50 border-green-200'
                      : 'bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200'
                  )}>
                    {!generationResult ? (
                      <>
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
                            <Zap className="w-5 h-5 text-blue-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-gray-900">Generate Letters</h3>
                            <p className="text-xs text-gray-500">
                              {mode === 'single' ? '1 PDF file' : `${employeeIds.length} files in ZIP`}
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => generateMutation.mutate()}
                          disabled={generateMutation.isPending}
                          className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-500/25 disabled:opacity-50"
                        >
                          {generateMutation.isPending ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              Generating...
                            </>
                          ) : (
                            <>
                              <Zap className="w-5 h-5" />
                              Generate & Download
                            </>
                          )}
                        </button>
                      </>
                    ) : generationResult.success ? (
                      <>
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
                            <CheckCircle2 className="w-5 h-5 text-green-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-gray-900">Ready to Download</h3>
                            <p className="text-xs text-green-600">
                              {generationResult.letterCount} letter{generationResult.letterCount > 1 ? 's' : ''} generated
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => generationResult.jobId && downloadMutation.mutate(generationResult.jobId)}
                          disabled={downloadMutation.isPending}
                          className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold rounded-xl hover:from-green-600 hover:to-emerald-700 transition-all shadow-lg shadow-green-500/25 disabled:opacity-50"
                        >
                          {downloadMutation.isPending ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              Downloading...
                            </>
                          ) : (
                            <>
                              <Download className="w-5 h-5" />
                              Download {mode === 'single' ? 'PDF' : 'ZIP'}
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => {
                            setGenerationResult(null)
                          }}
                          className="w-full mt-3 flex items-center justify-center gap-2 px-4 py-2 text-gray-600 font-medium rounded-lg hover:bg-white/50 transition-colors text-sm"
                        >
                          <RefreshCw className="w-4 h-4" />
                          Regenerate
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-3 mb-4">
                          <div className="w-10 h-10 bg-red-100 rounded-xl flex items-center justify-center">
                            <X className="w-5 h-5 text-red-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-gray-900">Generation Failed</h3>
                            <p className="text-xs text-red-600 line-clamp-2">{generationResult.message}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setGenerationResult(null)
                            generateMutation.mutate()
                          }}
                          className="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-gray-900 text-white font-semibold rounded-xl hover:bg-gray-800 transition-all"
                        >
                          <RefreshCw className="w-5 h-5" />
                          Try Again
                        </button>
                      </>
                    )}
                  </div>

                  {/* Info Card */}
                  <div className="bg-gray-50 rounded-xl p-4 border border-gray-100">
                    <h4 className="text-sm font-semibold text-gray-700 mb-3">Summary</h4>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-gray-500">Mode</span>
                        <span className="font-medium text-gray-900">
                          {mode === 'single' ? 'Single' : 'Bulk'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">Records</span>
                        <span className="font-medium text-gray-900">
                          {mode === 'single' ? 1 : employeeIds.length}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-gray-500">ID Column</span>
                        <span className="font-medium text-gray-900 truncate ml-2">{idColumn}</span>
                      </div>
                    </div>
                  </div>

                  {/* Start Over */}
                  <button
                    onClick={() => {
                      setCurrentStep('mode')
                      setGenerationResult(null)
                      setPdfPreview(null)
                      setPreviewEmployeeId(null)
                    }}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-gray-500 font-medium rounded-lg hover:bg-gray-100 transition-colors text-sm"
                  >
                    Start Over
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Navigation - Only show for steps before generate */}
          {currentStep !== 'generate' && (
            <div className="flex items-center justify-between px-8 py-6 bg-gray-50 border-t border-gray-100">
              <button
                onClick={prevStep}
                disabled={currentStep === 'mode'}
                className={clsx(
                  'flex items-center gap-2 px-5 py-2.5 font-semibold rounded-xl transition-colors',
                  currentStep === 'mode'
                    ? 'text-gray-300 cursor-not-allowed'
                    : 'text-gray-600 hover:bg-white hover:shadow-sm'
                )}
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>

              <button
                onClick={nextStep}
                disabled={!canProceed()}
                className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-semibold rounded-xl hover:from-blue-700 hover:to-indigo-700 transition-all shadow-lg shadow-blue-500/25 disabled:opacity-50 disabled:cursor-not-allowed disabled:shadow-none"
              >
                Continue
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  )
}
