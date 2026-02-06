import api from './api'
import type {
  LetterTemplate,
  LetterTemplateListItem,
  LetterTemplateCreate,
  LetterTemplateUpdate,
  LetterGenerateRequest,
  LetterGenerateResponse,
  LetterPreviewRequest,
  LetterPreviewResponse,
  LetterPdfPreviewRequest,
  LetterPdfPreviewResponse,
  TableColumnsResponse,
  VisualizationColumnsResponse,
} from '../types'

export const letterService = {
  // ============ Template CRUD ============

  async listTemplates(includeArchived = false): Promise<LetterTemplateListItem[]> {
    const response = await api.get<LetterTemplateListItem[]>('/letters/templates', {
      params: { include_archived: includeArchived },
    })
    return response.data
  },

  async getTemplate(id: number): Promise<LetterTemplate> {
    const response = await api.get<LetterTemplate>(`/letters/templates/${id}`)
    return response.data
  },

  async createTemplate(data: LetterTemplateCreate): Promise<LetterTemplate> {
    const response = await api.post<LetterTemplate>('/letters/templates', data)
    return response.data
  },

  async updateTemplate(id: number, data: LetterTemplateUpdate): Promise<LetterTemplate> {
    const response = await api.put<LetterTemplate>(`/letters/templates/${id}`, data)
    return response.data
  },

  async deleteTemplate(id: number): Promise<void> {
    await api.delete(`/letters/templates/${id}`)
  },

  async duplicateTemplate(id: number, name?: string): Promise<LetterTemplate> {
    const response = await api.post<LetterTemplate>(`/letters/templates/${id}/duplicate`, null, {
      params: name ? { name } : undefined,
    })
    return response.data
  },

  // ============ Table Columns ============

  async getTemplateColumns(templateId: number): Promise<TableColumnsResponse> {
    const response = await api.get<TableColumnsResponse>(`/letters/templates/${templateId}/columns`)
    return response.data
  },

  async getTableColumns(databaseId: number, tableId: number): Promise<TableColumnsResponse> {
    const response = await api.get<TableColumnsResponse>(
      `/letters/databases/${databaseId}/tables/${tableId}/columns`
    )
    return response.data
  },

  // ============ Visualization Columns ============

  async getVisualizationColumns(visualizationId: number): Promise<VisualizationColumnsResponse> {
    const response = await api.get<VisualizationColumnsResponse>(
      `/letters/visualizations/${visualizationId}/columns`
    )
    return response.data
  },

  // ============ Available Records ============

  async getAvailableRecords(params: {
    template_id: number
    id_column: string
    search?: string
    filter_column?: string
    filter_operator?: string
    filter_value?: string
  }): Promise<{ records: Record<string, any>[] }> {
    const response = await api.get<{ records: Record<string, any>[] }>('/letters/available-records', {
      params,
    })
    return response.data
  },

  // ============ Letter Generation ============

  async previewLetter(data: LetterPreviewRequest): Promise<LetterPreviewResponse> {
    const response = await api.post<LetterPreviewResponse>('/letters/preview', data)
    return response.data
  },

  async previewLetterPdf(data: LetterPdfPreviewRequest): Promise<LetterPdfPreviewResponse> {
    const response = await api.post<LetterPdfPreviewResponse>('/letters/preview-pdf', data)
    return response.data
  },

  async generateLetters(data: LetterGenerateRequest): Promise<LetterGenerateResponse> {
    const response = await api.post<LetterGenerateResponse>('/letters/generate', data)
    return response.data
  },

  async downloadGeneratedLetters(jobId: string): Promise<Blob> {
    const response = await api.get(`/letters/generate/${jobId}/download`, {
      responseType: 'blob',
    })
    return response.data
  },

  // Helper to trigger download
  downloadFile(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', filename)
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.URL.revokeObjectURL(url)
  },

  // ============ Letterhead Library ============

  async listLetterheads(includeArchived = false): Promise<LetterheadSummary[]> {
    const response = await api.get<LetterheadSummary[]>('/letters/letterheads', {
      params: { include_archived: includeArchived },
    })
    return response.data
  },

  async getLetterhead(id: number): Promise<Letterhead> {
    const response = await api.get<Letterhead>(`/letters/letterheads/${id}`)
    return response.data
  },

  async createLetterhead(data: LetterheadCreate): Promise<Letterhead> {
    const response = await api.post<Letterhead>('/letters/letterheads', data)
    return response.data
  },

  async updateLetterhead(id: number, data: LetterheadUpdate): Promise<Letterhead> {
    const response = await api.put<Letterhead>(`/letters/letterheads/${id}`, data)
    return response.data
  },

  async deleteLetterhead(id: number): Promise<void> {
    await api.delete(`/letters/letterheads/${id}`)
  },

  // ============ Custom Placeholders Library ============

  async listCustomPlaceholders(includeInactive = false): Promise<CustomPlaceholder[]> {
    const response = await api.get<CustomPlaceholder[]>('/letters/custom-placeholders', {
      params: { include_inactive: includeInactive },
    })
    return response.data
  },

  async getCustomPlaceholder(id: number): Promise<CustomPlaceholder> {
    const response = await api.get<CustomPlaceholder>(`/letters/custom-placeholders/${id}`)
    return response.data
  },

  async createCustomPlaceholder(data: CustomPlaceholderCreate): Promise<CustomPlaceholder> {
    const response = await api.post<CustomPlaceholder>('/letters/custom-placeholders', data)
    return response.data
  },

  async updateCustomPlaceholder(id: number, data: CustomPlaceholderUpdate): Promise<CustomPlaceholder> {
    const response = await api.put<CustomPlaceholder>(`/letters/custom-placeholders/${id}`, data)
    return response.data
  },

  async deleteCustomPlaceholder(id: number): Promise<void> {
    await api.delete(`/letters/custom-placeholders/${id}`)
  },

  // ============ Generated Letters ============

  async listGeneratedLetters(params: {
    status?: string
    template_id?: number
    employee_id?: string
    search?: string
    limit?: number
    offset?: number
  }): Promise<{ items: GeneratedLetter[]; total: number; limit: number; offset: number }> {
    const response = await api.get<{ items: GeneratedLetter[]; total: number; limit: number; offset: number }>(
      '/letters/generated',
      { params }
    )
    return response.data
  },

  async getGeneratedLetterCounts(): Promise<{ not_issued: number; issued: number; total: number }> {
    const response = await api.get<{ not_issued: number; issued: number; total: number }>(
      '/letters/generated/counts'
    )
    return response.data
  },

  async getGeneratedLetter(id: number): Promise<GeneratedLetter> {
    const response = await api.get<GeneratedLetter>(`/letters/generated/${id}`)
    return response.data
  },

  async downloadGeneratedLetterPdf(id: number): Promise<Blob> {
    const response = await api.get(`/letters/generated/${id}/pdf`, {
      responseType: 'blob',
    })
    return response.data
  },

  async saveGeneratedLetters(data: {
    letters: Array<{
      template_id: number
      template_name: string
      employee_id: string
      employee_name: string
      field_values: Record<string, any>
      pdf_data: string  // base64
      pdf_filename: string
    }>
    status: 'not_issued' | 'issued'
  }): Promise<{ success: boolean; letters: GeneratedLetter[]; count: number }> {
    const response = await api.post<{ success: boolean; letters: GeneratedLetter[]; count: number }>(
      '/letters/generated',
      data
    )
    return response.data
  },

  async issueLetter(id: number): Promise<GeneratedLetter> {
    const response = await api.patch<GeneratedLetter>(`/letters/generated/${id}/issue`)
    return response.data
  },

  async issueLettersBatch(letterIds: number[]): Promise<{ success: boolean; letters: GeneratedLetter[]; count: number }> {
    const response = await api.post<{ success: boolean; letters: GeneratedLetter[]; count: number }>(
      '/letters/generated/issue-batch',
      { letter_ids: letterIds }
    )
    return response.data
  },

  async deleteGeneratedLetter(id: number): Promise<void> {
    await api.delete(`/letters/generated/${id}`)
  },
}

// ============ Letterhead Types ============

export interface LetterheadSummary {
  id: number
  name: string
  description?: string
  thumbnail_data?: string
  width?: number
  height?: number
  is_default: boolean
  created_at?: string
}

export interface Letterhead extends LetterheadSummary {
  image_data: string
  is_archived: boolean
  updated_at?: string
}

export interface LetterheadCreate {
  name: string
  description?: string
  image_data: string
  is_default?: boolean
}

export interface LetterheadUpdate {
  name?: string
  description?: string
  is_default?: boolean
}

// ============ Custom Placeholder Types ============

export interface CustomPlaceholder {
  id: number
  name: string
  display_name: string
  description?: string
  scope: 'global' | 'per_employee'
  input_type: 'text' | 'date' | 'textarea'
  default_value?: string
  is_active: boolean
  created_at?: string
  updated_at?: string
}

export interface CustomPlaceholderCreate {
  name: string
  display_name?: string
  description?: string
  scope?: 'global' | 'per_employee'
  input_type?: 'text' | 'date' | 'textarea'
  default_value?: string
}

export interface CustomPlaceholderUpdate {
  name?: string
  display_name?: string
  description?: string
  scope?: 'global' | 'per_employee'
  input_type?: 'text' | 'date' | 'textarea'
  default_value?: string
  is_active?: boolean
}

// ============ Generated Letter Types ============

export interface GeneratedLetter {
  id: number
  template_id: number | null
  template_name: string
  employee_id: string
  employee_name: string
  field_values: Record<string, any>
  pdf_filename: string | null
  status: 'not_issued' | 'issued'
  generated_at: string
  issued_at: string | null
  created_at: string
}
