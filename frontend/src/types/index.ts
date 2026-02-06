// Dashboard types
export interface LayoutConfig {
  columns: number
  row_height: number
  margin: [number, number]
  container_padding: [number, number]
  breakpoints: {
    lg: number
    md: number
    sm: number
    xs: number
  }
}

export interface CardStyling {
  border_radius: number
  border_color: string
  border_width: number
  shadow: string
  background_color: string
  padding: number
}

export interface DashboardCard {
  id: number
  dashboard_id: number
  metabase_question_id: number | null
  visualization_id: number | null
  position_x: number
  position_y: number
  width: number
  height: number
  z_index: number
  custom_styling: CardStyling | null
  title_override: string | null
  show_title: boolean
  filter_mappings: FilterMapping[]
  responsive_layouts: Record<string, unknown>
  created_at: string
  updated_at: string | null
}

export interface FilterMapping {
  filter_id: number
  field_id: number
  parameter_id: string
}

export interface DashboardFilter {
  id: number
  dashboard_id: number
  name: string
  display_name: string
  filter_type: 'text' | 'number' | 'date' | 'dropdown'
  default_value: unknown
  options: unknown[]
  options_query_id: number | null
  position: number
  width: string
  is_required: boolean
  date_range_type: string | null
  created_at: string
  updated_at: string | null
}

export interface Dashboard {
  id: number
  name: string
  description: string | null
  metabase_dashboard_id: number | null
  layout_config: LayoutConfig
  theme: string
  custom_css: string | null
  background_color: string
  global_filters: unknown[]
  is_public: boolean
  public_uuid: string | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
  cards: DashboardCard[]
  filters: DashboardFilter[]
}

export interface DashboardCreate {
  name: string
  description?: string
  metabase_dashboard_id?: number
  layout_config?: Partial<LayoutConfig>
  theme?: string
  custom_css?: string
  background_color?: string
  global_filters?: unknown[]
  is_public?: boolean
}

export interface DashboardUpdate extends Partial<DashboardCreate> {
  is_archived?: boolean
}

export interface DashboardCardCreate {
  metabase_question_id?: number
  visualization_id?: number
  position_x?: number
  position_y?: number
  width?: number
  height?: number
  z_index?: number
  custom_styling?: Partial<CardStyling>
  title_override?: string
  show_title?: boolean
  filter_mappings?: FilterMapping[]
  responsive_layouts?: Record<string, unknown>
}

export interface DashboardCardUpdate extends Partial<DashboardCardCreate> {}

// Visualization types
export interface VisualizationCustomization {
  id: number
  visualization_id: number
  custom_colors: string[]
  color_palette_name: string
  custom_labels: Record<string, string>
  x_axis_label: string | null
  y_axis_label: string | null
  x_axis_format: string | null
  y_axis_format: string | null
  show_legend: boolean
  legend_position: string
  show_grid: boolean
  grid_color: string
  show_data_labels: boolean
  data_label_format: string | null
  goal_lines: GoalLine[]
  reference_lines: ReferenceLine[]
  hidden_columns: string[]
  column_order: string[]
  column_widths: Record<string, number>
  conditional_formatting: ConditionalFormat[]
  enable_animations: boolean
  created_at: string
  updated_at: string | null
}

export interface GoalLine {
  value: number
  label: string
  color: string
}

export interface ReferenceLine {
  value: number
  label: string
  color: string
  axis: 'x' | 'y'
}

export interface ConditionalFormat {
  column: string
  condition: string
  value: unknown
  color: string
  backgroundColor: string
}

export interface Visualization {
  id: number
  name: string
  description: string | null
  metabase_question_id: number | null
  database_id: number | null
  query_type: 'native' | 'mbql'
  native_query: string | null
  mbql_query: MBQLQuery | null
  visualization_type: VisualizationType
  visualization_settings: Record<string, unknown>
  is_archived: boolean
  is_query_locked: boolean
  collection_id: number | null
  created_at: string
  updated_at: string | null
  customization: VisualizationCustomization | null
}

export type VisualizationType = 'table' | 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'radar' | 'funnel' | 'composed'

export interface VisualizationCreate {
  name: string
  description?: string
  metabase_question_id?: number
  database_id?: number
  query_type?: 'native' | 'mbql'
  native_query?: string
  mbql_query?: object  // Full dataset query object: { database, type, query: MBQLQuery }
  visualization_type?: VisualizationType
  visualization_settings?: Record<string, unknown>
  customization?: Partial<VisualizationCustomization>
}

export interface VisualizationUpdate extends Partial<VisualizationCreate> {
  is_archived?: boolean
  is_query_locked?: boolean
  collection_id?: number
}

// MBQL Query types
export interface MBQLQuery {
  'source-table': number
  aggregation?: Aggregation[]
  breakout?: Breakout[]
  filter?: Filter
  'order-by'?: OrderBy[]
  limit?: number
  joins?: Join[]
}

export type Aggregation = ['count'] | ['sum', FieldRef] | ['avg', FieldRef] | ['max', FieldRef] | ['min', FieldRef]

export type FieldRef = ['field', number, FieldOptions | null]

export interface FieldOptions {
  'join-alias'?: string
  'source-field'?: number
}

export type Breakout = FieldRef

export type Filter = SimpleFilter | CompoundFilter

export type SimpleFilter = ['=' | '!=' | '>' | '<' | '>=' | '<=', FieldRef, unknown]

export type CompoundFilter = ['and' | 'or', ...Filter[]]

export type OrderBy = ['asc' | 'desc', FieldRef]

export interface Join {
  'source-table': number
  alias: string
  condition: Filter
  fields: 'all' | FieldRef[]
}

// Metabase types
export interface MetabaseDatabase {
  id: number
  name: string
  engine: string
  description: string | null
  is_sample: boolean
  tables: MetabaseTable[]
}

export interface MetabaseTable {
  id: number
  name: string
  display_name: string
  schema: string | null
  description: string | null
  db_id: number
  fields: MetabaseField[]
}

export interface MetabaseField {
  id: number
  name: string
  display_name: string
  base_type: string
  semantic_type: string | null
  description: string | null
  table_id: number
  fk_target_field_id: number | null
}

export interface MetabaseQuestion {
  id: number
  name: string
  display: string
  description: string | null
  dataset_query: MetabaseDatasetQuery
  visualization_settings: Record<string, unknown>
  collection_id: number | null
  created_at: string | null
  updated_at: string | null
}

export interface MetabaseDatasetQuery {
  database: number
  type: 'native' | 'query'
  native?: { query: string }
  query?: MBQLQuery
}

export interface MetabaseDashboard {
  id: number
  name: string
  description: string | null
  collection_id: number | null
  parameters: MetabaseParameter[]
  dashcards: MetabaseDashcard[]
  created_at: string | null
  updated_at: string | null
}

export interface MetabaseParameter {
  id: string
  name: string
  slug: string
  type: string
  default?: unknown
}

export interface MetabaseDashcard {
  id: number
  card_id: number
  row: number
  col: number
  size_x: number
  size_y: number
  parameter_mappings: ParameterMapping[]
}

export interface ParameterMapping {
  parameter_id: string
  card_id: number
  target: ['dimension', FieldRef]
}

export interface QueryResult {
  data: {
    rows: unknown[][]
    cols: QueryResultColumn[]
  }
  row_count: number
  status: string
}

export interface QueryResultColumn {
  name: string
  display_name: string
  base_type: string
}

// Grid Layout types (for react-grid-layout)
export interface GridLayout {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
  maxW?: number
  maxH?: number
  static?: boolean
}

export interface GridLayouts {
  lg: GridLayout[]
  md: GridLayout[]
  sm: GridLayout[]
  xs: GridLayout[]
}

// Report types - ReportBro-like designer
export type ReportElementType = 'text' | 'image' | 'line' | 'frame' | 'table' | 'chart'

// Section types for report structure
export type ReportSectionType = 'header' | 'content' | 'footer'

// Element position and size (absolute positioning like ReportBro)
export interface ElementPosition {
  x: number
  y: number
  width: number
  height: number
}

// Base element style properties
export interface ElementStyle {
  backgroundColor?: string
  borderWidth?: number
  borderColor?: string
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none'
  borderRadius?: number
  opacity?: number
}

// Text element properties
export interface TextElementStyle extends ElementStyle {
  fontSize: number
  fontFamily: string
  fontWeight: 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900'
  fontStyle: 'normal' | 'italic'
  textDecoration: 'none' | 'underline' | 'line-through'
  textAlign: 'left' | 'center' | 'right' | 'justify'
  verticalAlign: 'top' | 'middle' | 'bottom'
  color: string
  lineHeight: number
  letterSpacing: number
  padding: number
}

export interface TextElementConfig {
  content: string
  style: TextElementStyle
}

// Image element properties
export interface ImageElementConfig {
  src: string
  alt: string
  objectFit: 'contain' | 'cover' | 'fill' | 'none'
  style: ElementStyle
}

// Line element properties
export interface LineElementConfig {
  color: string
  thickness: number
  style: 'solid' | 'dashed' | 'dotted'
}

// Frame/Section element (container for grouping)
export interface FrameElementConfig {
  style: ElementStyle
  children: ReportElement[]
}

// Table element properties
export interface TableElementConfig {
  visualization_id?: number
  columns: TableColumn[]
  showHeader: boolean
  headerStyle: TextElementStyle
  rowStyle: TextElementStyle
  alternateRowColor?: string
  borderColor: string
  borderWidth: number
}

export interface TableColumn {
  id: string
  header: string
  width: number
  align: 'left' | 'center' | 'right'
}

// Chart element properties
export interface ChartElementConfig {
  visualization_id: number
  showTitle: boolean
  showLegend: boolean
}

// Union type for all element configs
export type ReportElementConfig =
  | TextElementConfig
  | ImageElementConfig
  | LineElementConfig
  | FrameElementConfig
  | TableElementConfig
  | ChartElementConfig

// Report element (the base unit on the canvas)
export interface ReportElement {
  id: string
  type: ReportElementType
  name: string
  section: ReportSectionType
  position: ElementPosition
  locked: boolean
  visible: boolean
  config: ReportElementConfig
}

// Page settings for the report
export interface PageSettings {
  pageSize: 'A4' | 'Letter' | 'Legal' | 'custom'
  orientation: 'portrait' | 'landscape'
  width: number  // in mm
  height: number // in mm
  margins: {
    top: number
    right: number
    bottom: number
    left: number
  }
  headerHeight: number
  footerHeight: number
}

// Default page sizes in mm
export const PAGE_SIZES = {
  A4: { width: 210, height: 297 },
  Letter: { width: 216, height: 279 },
  Legal: { width: 216, height: 356 },
}

// Legacy types for backward compatibility
export type BlockType = 'text' | 'visualization' | 'table' | 'divider' | 'image'

export interface CanvasPosition {
  x: number
  y: number
  width: number
  height: number
  rotation?: number
  zIndex?: number
}

export interface TextBlockStyle {
  fontSize: number
  fontWeight: 'normal' | 'bold' | '100' | '200' | '300' | '400' | '500' | '600' | '700' | '800' | '900'
  fontStyle?: 'normal' | 'italic'
  textAlign: 'left' | 'center' | 'right' | 'justify'
  color: string
  fontFamily?: string
  lineHeight?: number
  letterSpacing?: number
  textDecoration?: 'none' | 'underline' | 'line-through'
  backgroundColor?: string
  padding?: number
  borderRadius?: number
}

export interface TextBlockConfig {
  content: string
  style: TextBlockStyle
}

export interface ImageBlockConfig {
  src: string
  alt: string
  objectFit: 'contain' | 'cover' | 'fill' | 'none'
  opacity: number
  borderRadius: number
  borderWidth: number
  borderColor: string
  shadow: 'none' | 'sm' | 'md' | 'lg' | 'xl'
}

export interface VisualizationBlockConfig {
  visualization_id: number
  show_title: boolean
  show_description: boolean
  height: number
  x_axis_label_override?: string
  y_axis_label_override?: string
}

export interface TableBlockConfig {
  visualization_id: number
  show_title: boolean
  export_all_rows: boolean
  max_preview_rows: number
  custom_column_labels?: Record<string, string>
}

export interface DividerBlockConfig {
  style: 'solid' | 'dashed' | 'dotted'
  color: string
  margin: number
}

export interface ReportBlock {
  id: string
  type: BlockType
  order: number
  config: TextBlockConfig | VisualizationBlockConfig | TableBlockConfig | DividerBlockConfig | ImageBlockConfig
  canvasPosition?: CanvasPosition
}

export interface Report {
  id: number
  name: string
  description: string | null
  // New ReportBro-style elements
  elements?: ReportElement[]
  // Legacy blocks for backward compatibility
  blocks: ReportBlock[]
  settings: PageSettings
  is_public: boolean
  share_token: string | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ReportListItem {
  id: number
  name: string
  description: string | null
  block_count: number
  is_public: boolean
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ReportCreate {
  name: string
  description?: string
  elements?: ReportElement[]
  blocks?: ReportBlock[]
  settings?: PageSettings
}

export interface ReportUpdate {
  name?: string
  description?: string
  elements?: ReportElement[]
  blocks?: ReportBlock[]
  settings?: PageSettings
  is_public?: boolean
  is_archived?: boolean
}

export interface ShareResponse {
  share_url: string
  share_token: string
  is_public: boolean
}

// Excel Template Report types
export type PlaceholderType = 'table' | 'value' | 'chart'

export type DataSourceType = 'visualization' | 'saved_query' | 'inline_query'

export interface ExcelPlaceholder {
  id: string
  placeholder: string        // e.g., "{{table:sales_data}}"
  type: PlaceholderType
  name: string               // e.g., "sales_data"
  sheet_name: string
  cell_reference: string     // e.g., "A5"
}

export interface DataSourceMapping {
  type: DataSourceType
  source_id?: number         // Visualization or saved query ID
  query?: string             // Inline SQL query
  database_id?: number       // Database ID for inline queries
}

export interface ExcelTemplateReport {
  id: number
  name: string
  description: string | null
  template_filename: string | null
  placeholders: ExcelPlaceholder[]
  mappings: Record<string, DataSourceMapping>
  is_public: boolean
  share_token: string | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelTemplateReportListItem {
  id: number
  name: string
  description: string | null
  template_filename: string | null
  placeholder_count: number
  mapped_count: number
  is_public: boolean
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelTemplateReportCreate {
  name: string
  description?: string
}

export interface ExcelTemplateReportUpdate {
  name?: string
  description?: string
  mappings?: Record<string, DataSourceMapping>
  is_public?: boolean
  is_archived?: boolean
}

export interface TemplateUploadResponse {
  message: string
  filename: string
  placeholders: ExcelPlaceholder[]
}

// ============ New Excel Template Types ============

export interface CellStyle {
  font?: {
    name?: string
    size?: number
    bold?: boolean
    italic?: boolean
    color?: string
  }
  fill?: {
    color?: string
  }
  border?: {
    top?: { style?: string; color?: string }
    bottom?: { style?: string; color?: string }
    left?: { style?: string; color?: string }
    right?: { style?: string; color?: string }
  }
  alignment?: {
    horizontal?: 'left' | 'center' | 'right'
    vertical?: 'top' | 'middle' | 'bottom'
    wrapText?: boolean
  }
  numberFormat?: string
}

export interface Cell {
  value?: string | number | null
  formula?: string
  style?: CellStyle
}

export interface Sheet {
  name: string
  cells: Record<string, Cell>  // "A1" -> Cell
  merges: string[]             // ["A1:C1", "B5:B10"]
  columnWidths: Record<number, number>
  rowHeights: Record<number, number>
}

export interface TemplateStructure {
  sheets: Sheet[]
}

export interface ExcelTemplate {
  id: number
  name: string
  description: string | null
  file_name: string | null
  structure: TemplateStructure
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelTemplateListItem {
  id: number
  name: string
  description: string | null
  file_name: string | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelTemplateCreate {
  name: string
  description?: string
}

export interface ExcelTemplateUpdate {
  name?: string
  description?: string
  is_archived?: boolean
}

export interface ColumnMapping {
  source_column: string
  target_column: string
  header_label?: string  // Display name for Excel header (from custom_labels)
  format?: string
  visible?: boolean  // Whether to include this column in the report (default: true)
}

export interface ExcelDataSourceMapping {
  id: string
  visualization_id: number
  sheet_name: string
  start_cell: string
  columns: ColumnMapping[]
  include_header: boolean
  auto_expand: boolean
}

export interface ExcelReport {
  id: number
  name: string
  description: string | null
  template_id: number | null
  structure: TemplateStructure | null
  sheet_data: Record<string, any>
  data_sources: ExcelDataSourceMapping[]
  is_public: boolean
  share_token: string | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelReportListItem {
  id: number
  name: string
  description: string | null
  template_id: number | null
  template_name: string | null
  is_public: boolean
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface ExcelReportCreate {
  name: string
  description?: string
  template_id: number
  data_sources?: ExcelDataSourceMapping[]
}

export interface ExcelReportUpdate {
  name?: string
  description?: string
  sheet_data?: Record<string, any>
  data_sources?: ExcelDataSourceMapping[]
  is_public?: boolean
  is_archived?: boolean
}

// ============ Letter Template Types ============

export type LetterPlaceholderType = 'database' | 'manual'
export type LetterPlaceholderScope = 'global' | 'per_employee'
export type LetterPlaceholderInputType = 'text' | 'date' | 'textarea'

export interface LetterPlaceholder {
  name: string
  type: LetterPlaceholderType
  column?: string  // For database type: actual column name
  scope?: LetterPlaceholderScope  // For manual type: global or per_employee
  inputType?: LetterPlaceholderInputType  // Hint for what input to show during generation
}

export interface LetterTextStyle {
  fontSize?: number
  fontFamily?: string
  fontWeight?: string
  fontStyle?: string
  textDecoration?: string
  textAlign?: string
  color?: string
  backgroundColor?: string
  lineHeight?: number
  letterSpacing?: number
}

export interface LetterPageMargins {
  top: number
  right: number
  bottom: number
  left: number
}

export interface LetterPageSettings {
  size: string  // A4, Letter, Legal
  orientation: string  // portrait, landscape
  margins: LetterPageMargins
}

export interface LetterHeaderFooter {
  // New single background image format
  backgroundImage?: string | null  // Base64 or URL - full page background
  enabled?: boolean
  opacity?: number  // 0-100, allows content to be visible over the background
  // Content offset - extra space from top where content starts (to avoid overlapping letterhead header)
  contentTopOffset?: number  // Extra pixels to push content down from top margin
  // Legacy separate header/footer format (for backward compatibility)
  headerImage?: string | null  // Base64 or URL
  headerHeight?: number
  headerEnabled?: boolean
  footerImage?: string | null
  footerHeight?: number
  footerEnabled?: boolean
  showHeaderOnFirstPageOnly?: boolean
  showFooterOnFirstPageOnly?: boolean
}

export type LetterDataSourceType = 'table' | 'visualization'

export interface LetterTemplate {
  id: number
  name: string
  description: string | null
  content: string
  style: LetterTextStyle
  database_id: number | null
  table_id: number | null
  table_name: string | null
  // Visualization-based data source
  data_source_type?: LetterDataSourceType
  visualization_id?: number | null
  placeholders: LetterPlaceholder[]
  page_settings: LetterPageSettings
  header_footer?: LetterHeaderFooter | null
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface LetterTemplateListItem {
  id: number
  name: string
  description: string | null
  table_name: string | null
  placeholder_count: number
  is_archived: boolean
  created_at: string
  updated_at: string | null
}

export interface LetterTemplateCreate {
  name: string
  description?: string
  content?: string
  style?: LetterTextStyle
  database_id?: number
  table_id?: number
  table_name?: string
  // Visualization-based data source
  data_source_type?: LetterDataSourceType
  visualization_id?: number
  placeholders?: LetterPlaceholder[]
  page_settings?: LetterPageSettings
  header_footer?: LetterHeaderFooter
}

export interface LetterTemplateUpdate {
  name?: string
  description?: string
  content?: string
  style?: LetterTextStyle
  database_id?: number
  table_id?: number
  table_name?: string
  // Visualization-based data source
  data_source_type?: LetterDataSourceType
  visualization_id?: number
  placeholders?: LetterPlaceholder[]
  page_settings?: LetterPageSettings
  header_footer?: LetterHeaderFooter
  is_archived?: boolean
}

// Letter generation types
export interface ManualPlaceholderValue {
  placeholder_name: string
  value: string
}

export interface PerEmployeeValues {
  employee_id: string
  values: ManualPlaceholderValue[]
}

export interface LetterGenerateRequest {
  template_id: number
  mode: 'single' | 'bulk'
  employee_id?: string
  employee_ids?: string[]
  id_column: string
  global_values?: ManualPlaceholderValue[]
  per_employee_values?: PerEmployeeValues[]
  save_to_db?: boolean
  status?: 'not_issued' | 'issued'
}

export interface LetterGenerateResponse {
  success: boolean
  message: string
  job_id?: string
  download_url?: string
  letter_count: number
}

export interface LetterPreviewRequest {
  template_id: number
  sample_employee_id?: string
  id_column: string
  manual_values?: ManualPlaceholderValue[]
}

export interface LetterPreviewResponse {
  content: string
  employee_data?: Record<string, any>
}

export interface LetterPdfPreviewRequest {
  template_id: number
  employee_id: string
  id_column: string
  global_values?: ManualPlaceholderValue[]
  per_employee_values?: ManualPlaceholderValue[]
}

export interface LetterPdfPreviewResponse {
  success: boolean
  pdf_base64?: string
  image_base64?: string  // PNG image for clean preview without PDF viewer
  filename: string
  error?: string
  employee_data?: Record<string, any>
}

export interface TableColumnInfo {
  name: string
  display_name: string
  type: string
  base_type?: string
}

export interface TableColumnsResponse {
  database_id: number
  table_id: number
  table_name: string
  columns: TableColumnInfo[]
}

export interface VisualizationColumnsResponse {
  visualization_id: number
  visualization_name: string
  columns: TableColumnInfo[]
}
