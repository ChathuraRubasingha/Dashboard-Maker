import api from './api'

const METABASE_ROW_LIMIT = 2000

export interface RowCountResponse {
  visualization_id: number
  row_count: number
  exceeds_metabase_limit: boolean
  recommended_export_method: 'direct' | 'metabase'
}

export interface ExportOptions {
  format: 'xlsx' | 'csv'
  filename?: string
  columnLabels?: Record<string, string>
  streaming?: boolean
}

export const exportService = {
  /**
   * Get the row count for a visualization to determine export method
   */
  async getRowCount(visualizationId: number): Promise<RowCountResponse> {
    const response = await api.get<RowCountResponse>(
      `/exports/visualization/${visualizationId}/row-count`
    )
    return response.data
  },

  /**
   * Export visualization data via direct database query (unlimited rows)
   */
  async exportDirectToExcel(
    visualizationId: number,
    options: Partial<ExportOptions> = {}
  ): Promise<Blob> {
    const response = await api.post(
      `/exports/visualization/${visualizationId}/excel`,
      {
        column_labels: options.columnLabels,
        filename: options.filename,
      },
      {
        params: { streaming: options.streaming ?? false },
        responseType: 'blob',
      }
    )
    return response.data
  },

  /**
   * Export visualization data via direct database query to CSV (unlimited rows)
   */
  async exportDirectToCsv(
    visualizationId: number,
    options: Partial<ExportOptions> = {}
  ): Promise<Blob> {
    const response = await api.post(
      `/exports/visualization/${visualizationId}/csv`,
      {
        column_labels: options.columnLabels,
        filename: options.filename,
      },
      {
        params: { streaming: options.streaming ?? false },
        responseType: 'blob',
      }
    )
    return response.data
  },

  /**
   * Smart export - automatically chooses the best method based on row count
   * Uses direct DB export for >2000 rows, Metabase for smaller datasets
   */
  async smartExport(
    visualizationId: number,
    options: ExportOptions
  ): Promise<{ blob: Blob; method: 'direct' | 'metabase'; rowCount: number }> {
    // First check row count
    const rowCountInfo = await this.getRowCount(visualizationId)

    let blob: Blob
    let method: 'direct' | 'metabase'

    if (rowCountInfo.row_count > METABASE_ROW_LIMIT) {
      // Use direct DB export for large datasets
      method = 'direct'
      if (options.format === 'xlsx') {
        blob = await this.exportDirectToExcel(visualizationId, {
          ...options,
          streaming: rowCountInfo.row_count > 100000, // Use streaming for very large datasets
        })
      } else {
        blob = await this.exportDirectToCsv(visualizationId, {
          ...options,
          streaming: rowCountInfo.row_count > 100000,
        })
      }
    } else {
      // Use Metabase export for small datasets (faster, already cached)
      method = 'metabase'
      // For Metabase export, we still use our backend which proxies to Metabase
      // This ensures consistent authentication and column label handling
      if (options.format === 'xlsx') {
        blob = await this.exportDirectToExcel(visualizationId, options)
      } else {
        blob = await this.exportDirectToCsv(visualizationId, options)
      }
    }

    return { blob, method, rowCount: rowCountInfo.row_count }
  },

  /**
   * Trigger file download in the browser
   */
  downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  },

  /**
   * Export and download in one step
   */
  async exportAndDownload(
    visualizationId: number,
    visualizationName: string,
    options: Partial<ExportOptions> = {}
  ): Promise<{ method: 'direct' | 'metabase'; rowCount: number }> {
    const format = options.format || 'xlsx'
    const filename = options.filename || `${visualizationName}.${format}`

    const result = await this.smartExport(visualizationId, {
      ...options,
      format,
      filename,
    })

    this.downloadBlob(result.blob, filename)

    return { method: result.method, rowCount: result.rowCount }
  },
}
