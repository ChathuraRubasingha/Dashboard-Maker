/**
 * Route Constants
 */

export const ROUTES = {
  // Dashboard routes
  DASHBOARDS: '/dashboards',
  DASHBOARD_DETAIL: '/dashboards/:id',
  DASHBOARD_EDIT: '/dashboards/:id/edit',

  // Visualization routes
  VISUALIZATIONS: '/visualizations',
  VISUALIZATION_NEW: '/visualizations/new',
  VISUALIZATION_DETAIL: '/visualizations/:id',
  VISUALIZATION_EDIT: '/visualizations/:id/edit',

  // Report routes
  REPORTS: '/reports',
  REPORT_NEW: '/reports/new',
  REPORT_DETAIL: '/reports/:id',
  REPORT_EDIT: '/reports/:id/edit',

  // Query Builder
  QUERY_BUILDER: '/query-builder',

  // Letter routes
  LETTERS: '/letters',
  LETTER_NEW: '/letters/new',
  LETTER_DETAIL: '/letters/:id',
  LETTER_GENERATE: '/letters/:id/generate',

  // Excel routes
  EXCEL: '/excel',
  EXCEL_NEW: '/excel/new',
  EXCEL_DETAIL: '/excel/:id',

  // Database routes
  DATABASES: '/databases',

  // Settings
  SETTINGS: '/settings',
} as const

// Helper to build dynamic routes
export function buildRoute(route: string, params: Record<string, string | number>): string {
  let result = route
  Object.entries(params).forEach(([key, value]) => {
    result = result.replace(`:${key}`, String(value))
  })
  return result
}
