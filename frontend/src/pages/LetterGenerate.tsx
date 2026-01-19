import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useMutation } from '@tanstack/react-query'
import {
  ArrowLeft,
  Send,
  Loader2,
  User,
  Users,
  FileText,
  Download,
  CheckCircle,
  AlertCircle,
  ChevronRight,
  Database,
} from 'lucide-react'
import clsx from 'clsx'
import { letterService } from '../services/letterService'
import { metabaseService } from '../services/metabaseService'
import type {
  ManualPlaceholderValue,
  PerEmployeeValues,
} from '../types'

type Step = 'mode' | 'employees' | 'manual_values' | 'preview' | 'complete'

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

  // All database columns for ID selection
  const [allColumns, setAllColumns] = useState<{ name: string; table: string }[]>([])

  // Fetch template
  const { data: template, isLoading } = useQuery({
    queryKey: ['letter-template', id],
    queryFn: () => letterService.getTemplate(Number(id)),
    enabled: !!id,
  })

  // Fetch database columns when template is loaded
  useEffect(() => {
    const fetchColumns = async () => {
      if (template?.database_id) {
        try {
          const metadata = await metabaseService.getDatabaseMetadata(template.database_id)
          const columns: { name: string; table: string }[] = []
          for (const table of metadata.tables || []) {
            for (const field of table.fields || []) {
              columns.push({
                name: field.name,
                table: table.name,
              })
            }
          }
          setAllColumns(columns)
        } catch (error) {
          console.error('Failed to fetch database columns:', error)
        }
      }
    }
    fetchColumns()
  }, [template?.database_id])

  // Initialize manual values from template placeholders
  useEffect(() => {
    if (template) {
      const manualPlaceholders = template.placeholders.filter((p) => p.type === 'manual')

      // Initialize global values
      const globalPlaceholders = manualPlaceholders.filter((p) => p.scope === 'global')
      setGlobalValues(
        globalPlaceholders.map((p) => ({
          placeholder_name: p.name,
          value: '',
        }))
      )

      // Set default ID column from database placeholders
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
        per_employee_values: perEmployeeValues.filter((pev) => pev.values.some((v) => v.value)),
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

  // Parse bulk input into array of IDs
  const parseBulkInput = () => {
    const ids = bulkInput
      .split(/[\n,;]+/)
      .map((id) => id.trim())
      .filter((id) => id.length > 0)
    setEmployeeIds(ids)

    // Initialize per-employee values
    const perEmpPlaceholders = template?.placeholders.filter(
      (p) => p.type === 'manual' && p.scope === 'per_employee'
    )
    if (perEmpPlaceholders && perEmpPlaceholders.length > 0) {
      setPerEmployeeValues(
        ids.map((empId) => ({
          employee_id: empId,
          values: perEmpPlaceholders.map((p) => ({
            placeholder_name: p.name,
            value: '',
          })),
        }))
      )
    }
  }

  // Get manual placeholders
  const manualPlaceholders = template?.placeholders.filter((p) => p.type === 'manual') || []
  const globalPlaceholders = manualPlaceholders.filter((p) => p.scope === 'global')
  const perEmployeePlaceholders = manualPlaceholders.filter((p) => p.scope === 'per_employee')

  // Check if current step is valid to proceed
  const canProceed = () => {
    switch (currentStep) {
      case 'mode':
        return true
      case 'employees':
        return mode === 'single' ? employeeId.trim().length > 0 : employeeIds.length > 0
      case 'manual_values':
        return true // Manual values are optional
      case 'preview':
        return true
      default:
        return false
    }
  }

  // Go to next step
  const nextStep = () => {
    switch (currentStep) {
      case 'mode':
        setCurrentStep('employees')
        break
      case 'employees':
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setCurrentStep('preview')
        }
        break
      case 'manual_values':
        setCurrentStep('preview')
        break
      case 'preview':
        generateMutation.mutate()
        break
    }
  }

  // Go to previous step
  const prevStep = () => {
    switch (currentStep) {
      case 'employees':
        setCurrentStep('mode')
        break
      case 'manual_values':
        setCurrentStep('employees')
        break
      case 'preview':
        if (manualPlaceholders.length > 0) {
          setCurrentStep('manual_values')
        } else {
          setCurrentStep('employees')
        }
        break
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    )
  }

  if (!template) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900">Template not found</h2>
          <button
            onClick={() => navigate('/letters')}
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg"
          >
            Back to Templates
          </button>
        </div>
      </div>
    )
  }

  // Check if database is configured
  if (!template.database_id) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center max-w-md">
          <AlertCircle className="w-12 h-12 text-amber-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-gray-900 mb-2">No Data Source Configured</h2>
          <p className="text-gray-500 mb-6">
            This template doesn't have a database selected. Please edit the template and select a data source before generating letters.
          </p>
          <div className="flex gap-3 justify-center">
            <button
              onClick={() => navigate('/letters')}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
            >
              Back to Templates
            </button>
            <button
              onClick={() => navigate(`/letters/${id}`)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Edit Template
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-6 py-4">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate(`/letters/${id}`)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">Generate Letters</h1>
              <p className="text-sm text-gray-500">{template.name}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Progress Steps */}
      <div className="max-w-4xl mx-auto px-6 py-6">
        <div className="flex items-center justify-between mb-8">
          {['mode', 'employees', 'manual_values', 'preview'].map((step, index) => {
            const isActive = currentStep === step
            const isPast =
              ['mode', 'employees', 'manual_values', 'preview'].indexOf(currentStep) > index
            const isHidden = step === 'manual_values' && manualPlaceholders.length === 0

            if (isHidden) return null

            return (
              <div key={step} className="flex items-center">
                <div
                  className={clsx(
                    'w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium transition-colors',
                    isActive && 'bg-blue-600 text-white',
                    isPast && 'bg-blue-100 text-blue-600',
                    !isActive && !isPast && 'bg-gray-200 text-gray-500'
                  )}
                >
                  {isPast ? <CheckCircle className="w-5 h-5" /> : index + 1}
                </div>
                <span
                  className={clsx(
                    'ml-2 text-sm font-medium',
                    isActive && 'text-blue-600',
                    !isActive && 'text-gray-500'
                  )}
                >
                  {step === 'mode' && 'Mode'}
                  {step === 'employees' && 'Select Employees'}
                  {step === 'manual_values' && 'Fill Values'}
                  {step === 'preview' && 'Generate'}
                </span>
                {index < 3 && <ChevronRight className="w-5 h-5 text-gray-300 mx-4" />}
              </div>
            )
          })}
        </div>

        {/* Step Content */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-8">
          {/* Step 1: Mode Selection */}
          {currentStep === 'mode' && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-6">
                Select Generation Mode
              </h2>
              <div className="grid grid-cols-2 gap-4">
                <button
                  onClick={() => setMode('single')}
                  className={clsx(
                    'p-6 rounded-xl border-2 transition-all text-left',
                    mode === 'single'
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  )}
                >
                  <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center mb-4">
                    <User className="w-6 h-6 text-blue-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-1">Single Letter</h3>
                  <p className="text-sm text-gray-500">
                    Generate a letter for one employee
                  </p>
                </button>

                <button
                  onClick={() => setMode('bulk')}
                  className={clsx(
                    'p-6 rounded-xl border-2 transition-all text-left',
                    mode === 'bulk'
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                  )}
                >
                  <div className="w-12 h-12 bg-indigo-100 rounded-xl flex items-center justify-center mb-4">
                    <Users className="w-6 h-6 text-indigo-600" />
                  </div>
                  <h3 className="font-semibold text-gray-900 mb-1">Bulk Generation</h3>
                  <p className="text-sm text-gray-500">
                    Generate letters for multiple employees
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Step 2: Employee Selection */}
          {currentStep === 'employees' && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-6">
                {mode === 'single' ? 'Enter Employee ID' : 'Enter Employee IDs'}
              </h2>

              {/* ID Column Selection */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  ID Column (select the column that contains the unique identifier)
                </label>
                <select
                  value={idColumn}
                  onChange={(e) => setIdColumn(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  {allColumns.length > 0 ? (
                    // Show all database columns grouped by table
                    allColumns.map((col) => (
                      <option key={`${col.table}.${col.name}`} value={col.name}>
                        {col.name} ({col.table})
                      </option>
                    ))
                  ) : (
                    // Fallback to placeholder columns if database columns not loaded
                    template.placeholders
                      .filter((p) => p.type === 'database')
                      .map((p) => (
                        <option key={p.name} value={p.column || p.name}>
                          {p.name}
                        </option>
                      ))
                  )}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  This column will be used to look up records from the database
                </p>
              </div>

              {mode === 'single' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Employee ID
                  </label>
                  <input
                    type="text"
                    value={employeeId}
                    onChange={(e) => setEmployeeId(e.target.value)}
                    placeholder="Enter employee ID"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Employee IDs (one per line or comma-separated)
                  </label>
                  <textarea
                    value={bulkInput}
                    onChange={(e) => setBulkInput(e.target.value)}
                    onBlur={parseBulkInput}
                    placeholder="E001&#10;E002&#10;E003"
                    rows={6}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 font-mono text-sm"
                  />
                  {employeeIds.length > 0 && (
                    <p className="mt-2 text-sm text-gray-500">
                      {employeeIds.length} employee{employeeIds.length > 1 ? 's' : ''} selected
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step 3: Manual Values */}
          {currentStep === 'manual_values' && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-6">
                Fill Manual Placeholder Values
              </h2>

              {/* Global Values */}
              {globalPlaceholders.length > 0 && (
                <div className="mb-8">
                  <h3 className="text-sm font-medium text-gray-700 mb-4 flex items-center gap-2">
                    <Database className="w-4 h-4" />
                    Global Values (same for all letters)
                  </h3>
                  <div className="space-y-4">
                    {globalValues.map((gv, index) => (
                      <div key={gv.placeholder_name}>
                        <label className="block text-sm text-gray-600 mb-1">
                          @{'{' + gv.placeholder_name + '}'}
                        </label>
                        <input
                          type="text"
                          value={gv.value}
                          onChange={(e) => {
                            const newValues = [...globalValues]
                            newValues[index] = { ...gv, value: e.target.value }
                            setGlobalValues(newValues)
                          }}
                          placeholder={`Enter value for ${gv.placeholder_name}`}
                          className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Per-Employee Values */}
              {perEmployeePlaceholders.length > 0 && mode === 'bulk' && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-4 flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    Per-Employee Values
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-gray-50">
                          <th className="px-4 py-2 text-left font-medium text-gray-600">
                            Employee ID
                          </th>
                          {perEmployeePlaceholders.map((p) => (
                            <th key={p.name} className="px-4 py-2 text-left font-medium text-gray-600">
                              @{'{' + p.name + '}'}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {perEmployeeValues.map((pev, empIndex) => (
                          <tr key={pev.employee_id} className="border-t border-gray-100">
                            <td className="px-4 py-2 font-mono text-gray-900">
                              {pev.employee_id}
                            </td>
                            {pev.values.map((v, valIndex) => (
                              <td key={v.placeholder_name} className="px-4 py-2">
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
                                  className="w-full px-2 py-1 border border-gray-200 rounded"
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
                <p className="text-gray-500 text-center py-8">
                  No manual placeholders to fill.
                </p>
              )}
            </div>
          )}

          {/* Step 4: Preview & Generate */}
          {currentStep === 'preview' && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-6">
                Review & Generate
              </h2>

              <div className="bg-gray-50 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Template</span>
                  <span className="font-medium text-gray-900">{template.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">Mode</span>
                  <span className="font-medium text-gray-900">
                    {mode === 'single' ? 'Single Letter' : 'Bulk Generation'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-600">
                    {mode === 'single' ? 'Employee ID' : 'Number of Employees'}
                  </span>
                  <span className="font-medium text-gray-900">
                    {mode === 'single' ? employeeId : employeeIds.length}
                  </span>
                </div>
                {globalValues.filter((v) => v.value).length > 0 && (
                  <div className="pt-4 border-t border-gray-200">
                    <span className="text-sm font-medium text-gray-700 block mb-2">
                      Global Values
                    </span>
                    {globalValues
                      .filter((v) => v.value)
                      .map((v) => (
                        <div key={v.placeholder_name} className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">@{'{' + v.placeholder_name + '}'}</span>
                          <span className="text-gray-900">{v.value}</span>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="mt-6 p-4 bg-blue-50 rounded-xl flex items-start gap-3">
                <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-blue-900">Ready to generate</p>
                  <p className="text-sm text-blue-700 mt-1">
                    {mode === 'single'
                      ? 'A PDF letter will be generated for the selected employee.'
                      : `${employeeIds.length} PDF letters will be generated and packaged into a ZIP file.`}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Step 5: Complete */}
          {currentStep === 'complete' && generationResult && (
            <div className="text-center py-8">
              {generationResult.success ? (
                <>
                  <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <CheckCircle className="w-8 h-8 text-green-600" />
                  </div>
                  <h2 className="text-xl font-semibold text-gray-900 mb-2">
                    Letters Generated Successfully!
                  </h2>
                  <p className="text-gray-500 mb-8">
                    {generationResult.letterCount} letter
                    {generationResult.letterCount > 1 ? 's' : ''} generated
                  </p>
                  {generationResult.jobId && (
                    <button
                      onClick={() => downloadMutation.mutate(generationResult.jobId!)}
                      disabled={downloadMutation.isPending}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition-colors"
                    >
                      {downloadMutation.isPending ? (
                        <Loader2 className="w-5 h-5 animate-spin" />
                      ) : (
                        <Download className="w-5 h-5" />
                      )}
                      Download {mode === 'single' ? 'PDF' : 'ZIP'}
                    </button>
                  )}
                </>
              ) : (
                <>
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <AlertCircle className="w-8 h-8 text-red-600" />
                  </div>
                  <h2 className="text-xl font-semibold text-gray-900 mb-2">
                    Generation Failed
                  </h2>
                  <p className="text-gray-500 mb-8">{generationResult.message}</p>
                  <button
                    onClick={() => setCurrentStep('preview')}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gray-600 text-white font-medium rounded-xl hover:bg-gray-700 transition-colors"
                  >
                    Try Again
                  </button>
                </>
              )}
            </div>
          )}

          {/* Navigation Buttons */}
          {currentStep !== 'complete' && (
            <div className="flex items-center justify-between mt-8 pt-6 border-t border-gray-200">
              <button
                onClick={prevStep}
                disabled={currentStep === 'mode'}
                className={clsx(
                  'px-4 py-2 text-gray-600 font-medium rounded-lg transition-colors',
                  currentStep === 'mode'
                    ? 'opacity-50 cursor-not-allowed'
                    : 'hover:bg-gray-100'
                )}
              >
                Back
              </button>

              <button
                onClick={nextStep}
                disabled={!canProceed() || generateMutation.isPending}
                className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white font-medium rounded-xl hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : currentStep === 'preview' ? (
                  <>
                    <Send className="w-4 h-4" />
                    Generate Letters
                  </>
                ) : (
                  <>
                    Continue
                    <ChevronRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Back to Templates Link */}
        {currentStep === 'complete' && (
          <div className="text-center mt-6">
            <button
              onClick={() => navigate('/letters')}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              Back to Templates
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
