/**
 * GeneratedLetters Page
 *
 * Displays all generated letters with tabs for Not Issued / Issued / All.
 * Allows viewing, issuing, and deleting letters.
 */

import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  FileText,
  Eye,
  Send,
  Trash2,
  Download,
  Search,
  Loader2,
  CheckCircle2,
  Clock,
  Mail,
  Filter,
  RefreshCw,
  X,
} from 'lucide-react'
import { letterService } from '../services/letterService'

type TabType = 'not_issued' | 'issued' | 'all'

export default function GeneratedLetters() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<TabType>('not_issued')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedLetters, setSelectedLetters] = useState<number[]>([])
  const [previewLetterId, setPreviewLetterId] = useState<number | null>(null)
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  // Load PDF for preview when previewLetterId changes
  useEffect(() => {
    if (previewLetterId) {
      setPreviewLoading(true)
      letterService.downloadGeneratedLetterPdf(previewLetterId)
        .then((blob) => {
          const url = URL.createObjectURL(blob)
          setPreviewPdfUrl(url)
        })
        .catch((error) => {
          console.error('Error loading PDF preview:', error)
        })
        .finally(() => {
          setPreviewLoading(false)
        })
    } else {
      // Clean up the object URL when modal closes
      if (previewPdfUrl) {
        URL.revokeObjectURL(previewPdfUrl)
        setPreviewPdfUrl(null)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewLetterId])

  // Fetch letters
  const { data: lettersData, isLoading, refetch } = useQuery({
    queryKey: ['generated-letters', activeTab, searchQuery],
    queryFn: () =>
      letterService.listGeneratedLetters({
        status: activeTab === 'all' ? undefined : activeTab,
        search: searchQuery || undefined,
        limit: 100,
      }),
  })

  // Fetch counts
  const { data: counts } = useQuery({
    queryKey: ['generated-letters-counts'],
    queryFn: () => letterService.getGeneratedLetterCounts(),
  })

  // Issue letter mutation
  const issueMutation = useMutation({
    mutationFn: (letterId: number) => letterService.issueLetter(letterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['generated-letters'] })
      queryClient.invalidateQueries({ queryKey: ['generated-letters-counts'] })
    },
  })

  // Issue batch mutation
  const issueBatchMutation = useMutation({
    mutationFn: (letterIds: number[]) => letterService.issueLettersBatch(letterIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['generated-letters'] })
      queryClient.invalidateQueries({ queryKey: ['generated-letters-counts'] })
      setSelectedLetters([])
    },
  })

  // Delete letter mutation
  const deleteMutation = useMutation({
    mutationFn: (letterId: number) => letterService.deleteGeneratedLetter(letterId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['generated-letters'] })
      queryClient.invalidateQueries({ queryKey: ['generated-letters-counts'] })
    },
  })

  const letters = lettersData?.items || []
  const total = lettersData?.total || 0

  const handleSelectAll = () => {
    if (selectedLetters.length === letters.length) {
      setSelectedLetters([])
    } else {
      setSelectedLetters(letters.filter((l: any) => l.status === 'not_issued').map((l: any) => l.id))
    }
  }

  const handleSelectLetter = (letterId: number) => {
    if (selectedLetters.includes(letterId)) {
      setSelectedLetters(selectedLetters.filter((id) => id !== letterId))
    } else {
      setSelectedLetters([...selectedLetters, letterId])
    }
  }

  const handleDownloadPdf = async (letterId: number, filename: string) => {
    try {
      const blob = await letterService.downloadGeneratedLetterPdf(letterId)
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename || `letter_${letterId}.pdf`
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
    } catch (error) {
      console.error('Error downloading PDF:', error)
    }
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const tabs = [
    { id: 'not_issued' as TabType, label: 'Not Issued', count: counts?.not_issued || 0, icon: Clock },
    { id: 'issued' as TabType, label: 'Issued', count: counts?.issued || 0, icon: CheckCircle2 },
    { id: 'all' as TabType, label: 'All', count: counts?.total || 0, icon: FileText },
  ]

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/30 to-cyan-50/20">
      {/* Header */}
      <div className="bg-gradient-to-r from-sky-600 via-sky-500 to-cyan-500 text-white">
        <div className="max-w-7xl mx-auto px-6 py-8">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center">
              <Mail className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-3xl font-bold">Generated Letters</h1>
              <p className="text-sky-100 mt-1">View and manage all generated letters</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Tabs */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 mb-6">
          <div className="flex border-b border-slate-200">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 px-6 py-4 flex items-center justify-center gap-2 font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'text-sky-600 border-b-2 border-sky-500 bg-sky-50/50'
                    : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                }`}
              >
                <tab.icon className="w-5 h-5" />
                {tab.label}
                <span
                  className={`px-2.5 py-0.5 rounded-full text-sm ${
                    activeTab === tab.id
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {/* Toolbar */}
          <div className="p-4 flex items-center gap-4 border-b border-slate-100">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by employee name or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-0 rounded-xl focus:ring-2 focus:ring-sky-500 focus:bg-white transition-all"
              />
            </div>

            <button
              onClick={() => refetch()}
              className="p-2.5 hover:bg-slate-100 rounded-xl transition-colors"
              title="Refresh"
            >
              <RefreshCw className="w-5 h-5 text-slate-500" />
            </button>

            {activeTab === 'not_issued' && selectedLetters.length > 0 && (
              <button
                onClick={() => issueBatchMutation.mutate(selectedLetters)}
                disabled={issueBatchMutation.isPending}
                className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-teal-600 transition-all shadow-sm"
              >
                {issueBatchMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Issue Selected ({selectedLetters.length})
              </button>
            )}
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="flex items-center justify-center py-20">
                <Loader2 className="w-8 h-8 animate-spin text-sky-500" />
              </div>
            ) : letters.length === 0 ? (
              <div className="text-center py-20">
                <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <FileText className="w-10 h-10 text-slate-400" />
                </div>
                <h3 className="text-lg font-semibold text-slate-700">No letters found</h3>
                <p className="text-slate-500 mt-1">
                  {searchQuery
                    ? 'Try adjusting your search query'
                    : 'Generate letters from a template to see them here'}
                </p>
              </div>
            ) : (
              <table className="w-full">
                <thead>
                  <tr className="bg-slate-50">
                    {activeTab === 'not_issued' && (
                      <th className="w-12 px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedLetters.length === letters.filter((l: any) => l.status === 'not_issued').length}
                          onChange={handleSelectAll}
                          className="w-4 h-4 rounded border-slate-300 text-sky-500 focus:ring-sky-500"
                        />
                      </th>
                    )}
                    <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Template</th>
                    <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Employee</th>
                    <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Employee ID</th>
                    <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">
                      {activeTab === 'issued' ? 'Issued Date' : 'Generated Date'}
                    </th>
                    <th className="text-left px-4 py-3 text-sm font-semibold text-slate-600">Status</th>
                    <th className="text-right px-4 py-3 text-sm font-semibold text-slate-600">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {letters.map((letter: any) => (
                    <tr key={letter.id} className="hover:bg-slate-50 transition-colors">
                      {activeTab === 'not_issued' && (
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={selectedLetters.includes(letter.id)}
                            onChange={() => handleSelectLetter(letter.id)}
                            className="w-4 h-4 rounded border-slate-300 text-sky-500 focus:ring-sky-500"
                          />
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <span className="font-medium text-slate-900">{letter.template_name}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-700">{letter.employee_name}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-500 font-mono text-sm">{letter.employee_id}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-slate-500 text-sm">
                          {formatDate(letter.issued_at || letter.generated_at)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {letter.status === 'issued' ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-emerald-100 text-emerald-700 text-xs font-semibold rounded-full">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Issued
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-100 text-amber-700 text-xs font-semibold rounded-full">
                            <Clock className="w-3.5 h-3.5" />
                            Not Issued
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => setPreviewLetterId(letter.id)}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                            title="View"
                          >
                            <Eye className="w-4 h-4 text-slate-500" />
                          </button>
                          <button
                            onClick={() => handleDownloadPdf(letter.id, letter.pdf_filename)}
                            className="p-2 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Download PDF"
                          >
                            <Download className="w-4 h-4 text-slate-500" />
                          </button>
                          {letter.status === 'not_issued' && (
                            <>
                              <button
                                onClick={() => issueMutation.mutate(letter.id)}
                                disabled={issueMutation.isPending}
                                className="p-2 hover:bg-emerald-100 rounded-lg transition-colors"
                                title="Issue"
                              >
                                <Send className="w-4 h-4 text-emerald-600" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm('Are you sure you want to delete this letter?')) {
                                    deleteMutation.mutate(letter.id)
                                  }
                                }}
                                disabled={deleteMutation.isPending}
                                className="p-2 hover:bg-red-100 rounded-lg transition-colors"
                                title="Delete"
                              >
                                <Trash2 className="w-4 h-4 text-red-500" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Footer */}
          {total > 0 && (
            <div className="px-4 py-3 border-t border-slate-100 text-sm text-slate-500">
              Showing {letters.length} of {total} letters
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen PDF Preview */}
      {previewLetterId && (
        <div className="fixed inset-0 z-50 bg-white flex flex-col">
          {/* Top bar */}
          <div className="flex items-center justify-between px-4 py-3 bg-slate-100 border-b border-slate-200">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setPreviewLetterId(null)}
                className="flex items-center gap-2 px-3 py-2 text-slate-600 hover:bg-slate-200 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
                Close
              </button>
              <span className="text-slate-400">|</span>
              <span className="font-medium text-slate-700">
                {letters.find((l: any) => l.id === previewLetterId)?.employee_name} - {letters.find((l: any) => l.id === previewLetterId)?.template_name}
              </span>
            </div>
            <button
              onClick={() => {
                const letter = letters.find((l: any) => l.id === previewLetterId)
                if (letter) {
                  handleDownloadPdf(letter.id, letter.pdf_filename)
                }
              }}
              className="flex items-center gap-2 px-4 py-2 bg-sky-500 text-white font-semibold rounded-lg hover:bg-sky-600 transition-colors"
            >
              <Download className="w-4 h-4" />
              Download
            </button>
          </div>
          {/* PDF Viewer */}
          <div className="flex-1">
            {previewLoading ? (
              <div className="flex items-center justify-center h-full">
                <Loader2 className="w-10 h-10 animate-spin text-sky-500" />
              </div>
            ) : previewPdfUrl ? (
              <iframe
                src={`${previewPdfUrl}#toolbar=1&navpanes=0&view=FitH`}
                className="w-full h-full"
                title="Letter Preview"
                style={{ colorScheme: 'light' }}
              />
            ) : (
              <div className="flex items-center justify-center h-full text-slate-500">
                Failed to load PDF preview
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
