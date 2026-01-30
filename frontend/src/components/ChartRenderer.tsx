import { useState } from 'react'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  ZAxis,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  FunnelChart,
  Funnel,
  LabelList,
  ComposedChart,
} from 'recharts'
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Filter } from 'lucide-react'
import type { QueryResult, VisualizationType } from '../types'
import {
  ColumnFilterPopup,
  FilterBar,
  useTableFilters,
  getColumnTypeFromBaseType,
  type ColumnFilter,
} from './TableFilters'

interface Props {
  data: QueryResult
  type: VisualizationType
  colors?: string[]
  showLegend?: boolean
  showGrid?: boolean
  xAxisLabel?: string
  yAxisLabel?: string
  customLabels?: Record<string, string> // For table column labels
  onFiltersChange?: (filters: ColumnFilter[]) => void // For table filtering
  isFilterLoading?: boolean // Show loading state while filtering
}

const DEFAULT_COLORS = [
  '#509EE3',
  '#88BF4D',
  '#A989C5',
  '#EF8C8C',
  '#F9D45C',
  '#F2A86F',
  '#98D9D9',
  '#7172AD',
]

// Table with pagination component
interface TableColumn {
  name: string
  display_name: string
  base_type?: string
}

interface TableWithPaginationProps {
  rows: unknown[][]
  columns: TableColumn[]
  getColumnLabel: (col: TableColumn) => string
  rowsPerPage: number
  onFiltersChange?: (filters: ColumnFilter[]) => void
  isFilterLoading?: boolean
}

function TableWithPagination({ rows, columns, getColumnLabel, rowsPerPage, onFiltersChange, isFilterLoading }: TableWithPaginationProps) {
  const [currentPage, setCurrentPage] = useState(1)
  const [pageInput, setPageInput] = useState('1')
  const [activeFilterColumn, setActiveFilterColumn] = useState<string | null>(null)
  const [filterPopupPosition, setFilterPopupPosition] = useState<{ top: number; left: number } | null>(null)

  const { filters, addFilter, removeFilter, clearFilters, getFilter, hasActiveFilters } = useTableFilters({
    onFiltersChange,
    debounceMs: 500,
  })

  const handleFilterClick = (col: TableColumn, event: React.MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    setFilterPopupPosition({
      top: rect.bottom + 4,
      left: Math.max(rect.left - 100, 8), // Offset to center popup, with min left margin
    })
    setActiveFilterColumn(col.name)
  }

  const handleCloseFilterPopup = () => {
    setActiveFilterColumn(null)
    setFilterPopupPosition(null)
  }

  const getActiveFilterColumn = () => {
    if (!activeFilterColumn) return null
    return columns.find((col) => col.name === activeFilterColumn) || null
  }

  const totalRows = rows.length
  const totalPages = Math.ceil(totalRows / rowsPerPage)
  const startIndex = (currentPage - 1) * rowsPerPage
  const endIndex = Math.min(startIndex + rowsPerPage, totalRows)
  const currentRows = rows.slice(startIndex, endIndex)

  const goToPage = (page: number) => {
    const newPage = Math.max(1, Math.min(page, totalPages))
    setCurrentPage(newPage)
    setPageInput(String(newPage))
  }

  const handlePageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPageInput(e.target.value)
  }

  const handlePageInputBlur = () => {
    const page = parseInt(pageInput, 10)
    if (!isNaN(page)) {
      goToPage(page)
    } else {
      setPageInput(String(currentPage))
    }
  }

  const handlePageInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      handlePageInputBlur()
    }
  }

  const activeColumn = getActiveFilterColumn()

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Filter Bar */}
      {hasActiveFilters && (
        <FilterBar
          filters={filters}
          onRemoveFilter={removeFilter}
          onClearAll={clearFilters}
          isLoading={isFilterLoading}
        />
      )}

      {/* Table container - scrollable area */}
      <div className="flex-1 overflow-auto">
        <table className="min-w-full">
          {/* Sticky header with improved styling */}
          <thead className="bg-gray-50/95 backdrop-blur-sm sticky top-0 z-10">
            <tr className="border-b-2 border-gray-200">
              {columns.map((col, index) => {
                const hasFilter = filters.some((f) => f.columnName === col.name)
                return (
                  <th
                    key={index}
                    className="px-5 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider whitespace-nowrap group"
                  >
                    <div className="flex items-center gap-2">
                      <span>{getColumnLabel(col)}</span>
                      <button
                        onClick={(e) => handleFilterClick(col, e)}
                        className={`p-1 rounded transition-all ${
                          hasFilter
                            ? 'bg-emerald-100 text-emerald-600'
                            : 'hover:bg-gray-200 text-gray-400 hover:text-gray-600'
                        }`}
                        title={`Filter by ${getColumnLabel(col)}`}
                      >
                        <Filter className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>
          {/* Body with improved row styling */}
          <tbody className="bg-white">
            {currentRows.map((row, rowIndex) => (
              <tr
                key={startIndex + rowIndex}
                className={`
                  transition-colors duration-150
                  hover:bg-emerald-50/50
                  ${rowIndex % 2 === 0 ? 'bg-white' : 'bg-gray-50/30'}
                  border-b border-gray-100
                `}
              >
                {row.map((cell, cellIndex) => (
                  <td
                    key={cellIndex}
                    className="px-5 py-4 text-sm text-gray-700 whitespace-nowrap"
                  >
                    {formatCellValue(cell, columns[cellIndex]?.base_type)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {totalRows === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-gray-500">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center mb-3">
              <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </div>
            <p className="font-medium text-gray-900">No data available</p>
          </div>
        )}
      </div>

      {/* Improved pagination controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between px-5 py-4 bg-gray-50 border-t border-gray-200">
          <div className="text-sm text-gray-600 font-medium">
            Showing <span className="text-gray-900">{startIndex + 1}</span> - <span className="text-gray-900">{endIndex}</span> of <span className="text-gray-900">{totalRows}</span> rows
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => goToPage(1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="First page"
            >
              <ChevronsLeft className="w-4 h-4 text-gray-600" />
            </button>
            <button
              onClick={() => goToPage(currentPage - 1)}
              disabled={currentPage === 1}
              className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Previous page"
            >
              <ChevronLeft className="w-4 h-4 text-gray-600" />
            </button>

            {/* Page number input */}
            <div className="flex items-center gap-2 px-3">
              <span className="text-sm text-gray-600">Page</span>
              <input
                type="text"
                value={pageInput}
                onChange={handlePageInputChange}
                onBlur={handlePageInputBlur}
                onKeyDown={handlePageInputKeyDown}
                className="w-14 px-2 py-1.5 text-sm text-center border border-gray-200 rounded-lg focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none"
              />
              <span className="text-sm text-gray-600">of {totalPages}</span>
            </div>

            <button
              onClick={() => goToPage(currentPage + 1)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Next page"
            >
              <ChevronRight className="w-4 h-4 text-gray-600" />
            </button>
            <button
              onClick={() => goToPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-2 rounded-lg hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Last page"
            >
              <ChevronsRight className="w-4 h-4 text-gray-600" />
            </button>
          </div>
        </div>
      )}

      {/* Column Filter Popup */}
      {activeColumn && activeFilterColumn && filterPopupPosition && (
        <ColumnFilterPopup
          columnName={activeColumn.name}
          columnDisplayName={getColumnLabel(activeColumn)}
          columnType={getColumnTypeFromBaseType(activeColumn.base_type)}
          existingFilter={getFilter(activeColumn.name)}
          onApply={addFilter}
          onClear={() => removeFilter(activeColumn.name)}
          onClose={handleCloseFilterPopup}
          position={filterPopupPosition}
        />
      )}
    </div>
  )
}

export default function ChartRenderer({
  data,
  type,
  colors = DEFAULT_COLORS,
  showLegend = true,
  showGrid = true,
  xAxisLabel,
  yAxisLabel,
  customLabels = {},
  onFiltersChange,
  isFilterLoading,
}: Props) {
  // Helper to get column display name (custom label or original)
  const getColumnLabel = (col: { name: string; display_name: string }) => {
    return customLabels[col.name] || col.display_name || col.name
  }
  // Transform data for charts
  const chartData = data.data.rows.map((row) => {
    const obj: Record<string, unknown> = {}
    data.data.cols.forEach((col, index) => {
      obj[col.display_name || col.name] = row[index]
    })
    return obj
  })

  const columns = data.data.cols
  const xKey = columns[0]?.display_name || columns[0]?.name || 'x'
  const valueKeys = columns.slice(1).map((col) => col.display_name || col.name)

  // Table view with pagination
  if (type === 'table') {
    return (
      <TableWithPagination
        rows={data.data.rows}
        columns={columns}
        getColumnLabel={getColumnLabel}
        rowsPerPage={24}
        onFiltersChange={onFiltersChange}
        isFilterLoading={isFilterLoading}
      />
    )
  }

  // Bar chart
  if (type === 'bar') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />}
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
            label={xAxisLabel ? { value: xAxisLabel, position: 'bottom' } : undefined}
          />
          <YAxis
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
            label={yAxisLabel ? { value: yAxisLabel, angle: -90, position: 'left' } : undefined}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
          {valueKeys.map((key, index) => (
            <Bar
              key={key}
              dataKey={key}
              fill={colors[index % colors.length]}
              radius={[4, 4, 0, 0]}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    )
  }

  // Line chart
  if (type === 'line') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />}
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#e0e0e0' }} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
          {valueKeys.map((key, index) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={colors[index % colors.length]}
              strokeWidth={2}
              dot={{ fill: colors[index % colors.length], strokeWidth: 0, r: 4 }}
              activeDot={{ r: 6 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    )
  }

  // Area chart
  if (type === 'area') {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />}
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          <YAxis tick={{ fontSize: 12 }} tickLine={false} axisLine={{ stroke: '#e0e0e0' }} />
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
          {valueKeys.map((key, index) => (
            <Area
              key={key}
              type="monotone"
              dataKey={key}
              stroke={colors[index % colors.length]}
              fill={colors[index % colors.length]}
              fillOpacity={0.2}
              strokeWidth={2}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    )
  }

  // Pie chart
  if (type === 'pie') {
    const pieData = chartData.map((item, index) => ({
      name: String(item[xKey]),
      value: Number(item[valueKeys[0]] || 0),
      fill: colors[index % colors.length],
    }))

    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={pieData}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            outerRadius="80%"
            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
            labelLine={false}
          >
            {pieData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
          </Pie>
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
        </PieChart>
      </ResponsiveContainer>
    )
  }

  // Scatter chart
  if (type === 'scatter') {
    const xDataKey = columns[0]?.display_name || columns[0]?.name || 'x'
    const yDataKey = columns[1]?.display_name || columns[1]?.name || 'y'
    const zDataKey = columns[2]?.display_name || columns[2]?.name // Optional size

    return (
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 20, right: 30, bottom: 20, left: 20 }}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />}
          <XAxis
            type="number"
            dataKey={xDataKey}
            name={xDataKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          <YAxis
            type="number"
            dataKey={yDataKey}
            name={yDataKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          {zDataKey && <ZAxis type="number" dataKey={zDataKey} range={[50, 400]} name={zDataKey} />}
          <Tooltip
            cursor={{ strokeDasharray: '3 3' }}
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
          <Scatter
            name="Data"
            data={chartData}
            fill={colors[0]}
          />
        </ScatterChart>
      </ResponsiveContainer>
    )
  }

  // Radar chart
  if (type === 'radar') {
    // For radar, first column is the metric name, rest are values for different entities
    // Transform data: each row becomes a metric with values for each entity
    const radarData = chartData.map((item) => {
      const metric = String(item[xKey])
      const dataPoint: Record<string, unknown> = { metric }
      valueKeys.forEach((key) => {
        dataPoint[key] = Number(item[key] || 0)
      })
      return dataPoint
    })

    return (
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
          <PolarGrid stroke="#e0e0e0" />
          <PolarAngleAxis dataKey="metric" tick={{ fontSize: 11 }} />
          <PolarRadiusAxis tick={{ fontSize: 10 }} />
          {valueKeys.map((key, index) => (
            <Radar
              key={key}
              name={key}
              dataKey={key}
              stroke={colors[index % colors.length]}
              fill={colors[index % colors.length]}
              fillOpacity={0.2}
              strokeWidth={2}
            />
          ))}
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
        </RadarChart>
      </ResponsiveContainer>
    )
  }

  // Funnel chart
  if (type === 'funnel') {
    const funnelData = chartData.map((item, index) => ({
      name: String(item[xKey]),
      value: Number(item[valueKeys[0]] || 0),
      fill: colors[index % colors.length],
    }))

    return (
      <ResponsiveContainer width="100%" height="100%">
        <FunnelChart>
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          <Funnel
            data={funnelData}
            dataKey="value"
            nameKey="name"
            isAnimationActive
          >
            {funnelData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.fill} />
            ))}
            <LabelList
              position="center"
              fill="#fff"
              stroke="none"
              fontSize={12}
              formatter={(value: number) => value.toLocaleString()}
            />
          </Funnel>
          {showLegend && <Legend />}
        </FunnelChart>
      </ResponsiveContainer>
    )
  }

  // Composed chart (Bar + Line)
  if (type === 'composed') {
    // First value column as bars, rest as lines
    const barKey = valueKeys[0]
    const lineKeys = valueKeys.slice(1)

    return (
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
          {showGrid && <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />}
          <XAxis
            dataKey={xKey}
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          <YAxis
            tick={{ fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: '#e0e0e0' }}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: 8,
              fontSize: 12,
            }}
          />
          {showLegend && <Legend />}
          {barKey && (
            <Bar
              dataKey={barKey}
              fill={colors[0]}
              radius={[4, 4, 0, 0]}
              barSize={30}
            />
          )}
          {lineKeys.map((key, index) => (
            <Line
              key={key}
              type="monotone"
              dataKey={key}
              stroke={colors[(index + 1) % colors.length]}
              strokeWidth={2}
              dot={{ fill: colors[(index + 1) % colors.length], strokeWidth: 0, r: 4 }}
            />
          ))}
        </ComposedChart>
      </ResponsiveContainer>
    )
  }

  // Default: unsupported type
  return (
    <div className="text-center text-gray-500 py-8">
      Unsupported chart type: {type}
    </div>
  )
}

function formatCellValue(value: unknown, baseType?: string): string {
  if (value === null || value === undefined) {
    return '-'
  }

  if (baseType?.includes('DateTime') || baseType?.includes('Date')) {
    try {
      return new Date(String(value)).toLocaleString()
    } catch {
      return String(value)
    }
  }

  if (typeof value === 'number') {
    return value.toLocaleString()
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No'
  }

  return String(value)
}
