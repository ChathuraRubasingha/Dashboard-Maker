/**
 * LetterRenderer Component
 *
 * Renders a letter template with data, using the exact same DOM structure
 * as LetterBuilder. This ensures that PDF generation via domToPng + jsPDF
 * produces output identical to what users see in the editor.
 *
 * Usage:
 * - Provide a template with content, style, page_settings, header_footer
 * - Provide data to replace placeholders
 * - Use the ref to capture the rendered letter for PDF export
 */

import { forwardRef, useMemo } from 'react'
import type {
  LetterTemplate,
  LetterPlaceholder,
  ManualPlaceholderValue,
} from '../../types'

// Page size dimensions in pixels (at 96 DPI, matching browser rendering)
const PAGE_SIZES: Record<string, { width: number; height: number }> = {
  A4: { width: 794, height: 1123 },       // 210mm x 297mm at 96 DPI
  Letter: { width: 816, height: 1056 },   // 8.5" x 11" at 96 DPI
  Legal: { width: 816, height: 1344 },    // 8.5" x 14" at 96 DPI
}

/**
 * Format a value if it's an ISO date string
 * Converts "2022-07-01T00:00:00+05:30" to "01 July 2022"
 */
function formatValue(value: string): string {
  if (!value) return value

  // Check if it looks like an ISO date string (with or without time/timezone)
  // Patterns: 2022-07-01, 2022-07-01T00:00:00, 2022-07-01T00:00:00+05:30, 2022-07-01T00:00:00Z
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}([.]\d+)?(Z|[+-]\d{2}:\d{2})?)?$/

  if (isoDatePattern.test(value)) {
    try {
      const date = new Date(value)
      // Check if it's a valid date
      if (!isNaN(date.getTime())) {
        // Format as "01 July 2022"
        return date.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'long',
          year: 'numeric'
        })
      }
    } catch {
      // If parsing fails, return original value
      return value
    }
  }

  return value
}

interface LetterRendererProps {
  template: LetterTemplate
  employeeData?: Record<string, any>  // Data from database/visualization query
  manualValues?: ManualPlaceholderValue[]  // Manual placeholder values
  scale?: number  // Zoom scale (default 1)
}

/**
 * Replace placeholders in content with actual data
 *
 * Handles two placeholder formats:
 * 1. HTML span format from editor: <span class="placeholder-tag" data-placeholder="column_name">[Display Name]</span>
 * 2. Text format: @{column_name}
 */
function replacePlaceholders(
  content: string,
  placeholders: LetterPlaceholder[],
  employeeData: Record<string, any>,
  manualValues: ManualPlaceholderValue[]
): string {
  let result = content

  // Create a map for manual values for quick lookup
  const manualMap = new Map(manualValues.map(v => [v.placeholder_name, v.value]))

  // Create a lookup function for getting placeholder values
  const getPlaceholderValue = (name: string): string => {
    // First check if it's a defined placeholder
    const placeholder = placeholders.find(p => p.name === name || p.column === name)

    if (placeholder) {
      // ALWAYS check manualMap first for overrides (from grid editor)
      // This applies to both database and manual type placeholders
      const overrideValue = manualMap.get(placeholder.name)
      if (overrideValue !== undefined && overrideValue !== '') {
        return formatValue(overrideValue)
      }

      if (placeholder.type === 'database') {
        // Fall back to database value if no override
        const value = employeeData[placeholder.column || placeholder.name]
             ?? employeeData[placeholder.name]
             ?? ''
        return value != null ? formatValue(String(value)) : ''
      } else if (placeholder.type === 'manual') {
        // For manual placeholders, return empty string if no override
        return ''
      }
    }

    // Check manual values directly first (for overrides)
    const manualValue = manualMap.get(name)
    if (manualValue !== undefined && manualValue !== '') {
      return formatValue(manualValue)
    }

    // If not a defined placeholder, try direct lookup in employee data
    const directValue = employeeData[name]
    if (directValue != null) {
      return formatValue(String(directValue))
    }

    return ''
  }

  // Replace HTML span placeholders: <span class="placeholder-tag" data-placeholder="column_name">[Display Name]</span>
  // This regex matches the entire span element
  const spanPattern = /<span[^>]*class="[^"]*placeholder-tag[^"]*"[^>]*data-placeholder="([^"]+)"[^>]*>[^<]*<\/span>/gi
  result = result.replace(spanPattern, (match, placeholderName) => {
    const value = getPlaceholderValue(placeholderName)
    return value || match // Keep original if no value found
  })

  // Also replace @{name} format for backward compatibility
  for (const placeholder of placeholders) {
    const pattern = new RegExp(`@\\{${escapeRegExp(placeholder.name)}\\}`, 'g')
    const value = getPlaceholderValue(placeholder.name)
    result = result.replace(pattern, value)
  }

  return result
}

function escapeRegExp(string: string): string {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * LetterRenderer - Renders a letter template with exact editor styling
 *
 * This component produces a DOM structure identical to LetterBuilder's editor,
 * allowing domToPng to capture it for perfect PDF generation.
 */
const LetterRenderer = forwardRef<HTMLDivElement, LetterRendererProps>(
  ({ template, employeeData = {}, manualValues = [], scale = 1 }, ref) => {
    // Get page dimensions
    const pageSize = template.page_settings?.size || 'A4'
    const orientation = template.page_settings?.orientation || 'portrait'
    const baseDimensions = PAGE_SIZES[pageSize] || PAGE_SIZES.A4

    const pageDimensions = useMemo(() => {
      if (orientation === 'landscape') {
        return { width: baseDimensions.height, height: baseDimensions.width }
      }
      return baseDimensions
    }, [baseDimensions, orientation])

    // Get margins
    const pageMargins = template.page_settings?.margins || {
      top: 72,
      right: 72,
      bottom: 72,
      left: 72,
    }

    // Get letterhead settings
    const letterhead = template.header_footer || {
      enabled: false,
      backgroundImage: null,
      opacity: 100,
      contentTopOffset: 0,
    }

    // Get text style
    const style = template.style || {}
    const fontSize = style.fontSize || 14
    const fontFamily = style.fontFamily || 'Arial, sans-serif'
    const lineHeight = style.lineHeight || 1.75
    const color = style.color || '#000000'

    // Replace placeholders in content
    const renderedContent = useMemo(() => {
      return replacePlaceholders(
        template.content || '',
        template.placeholders || [],
        employeeData,
        manualValues
      )
    }, [template.content, template.placeholders, employeeData, manualValues])

    // Calculate content padding (matches LetterBuilder exactly)
    const contentTopOffset = letterhead.enabled ? (letterhead.contentTopOffset || 0) : 0
    const paddingTop = (pageMargins.top + contentTopOffset) * scale
    const paddingRight = pageMargins.right * scale
    const paddingBottom = pageMargins.bottom * scale
    const paddingLeft = pageMargins.left * scale

    return (
      <div
        ref={ref}
        className="bg-white relative"
        style={{
          width: `${pageDimensions.width * scale}px`,
          minHeight: `${pageDimensions.height * scale}px`,
          // Don't add shadow here - it would be captured in the screenshot
        }}
      >
        {/* Letterhead Background - Full page coverage */}
        {letterhead.enabled && letterhead.backgroundImage && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              opacity: (letterhead.opacity ?? 100) / 100,
            }}
          >
            <img
              src={letterhead.backgroundImage}
              alt="Letterhead Background"
              className="w-full h-full object-cover"
              crossOrigin="anonymous"
            />
          </div>
        )}

        {/* Letter Content - Styled exactly like the editor */}
        <div
          className="relative z-10"
          style={{
            padding: `${paddingTop}px ${paddingRight}px ${paddingBottom}px ${paddingLeft}px`,
            fontFamily: fontFamily,
            fontSize: `${fontSize * scale}px`,
            lineHeight: lineHeight,
            color: color,
            minHeight: `${pageDimensions.height * scale}px`,
            boxSizing: 'border-box',
          }}
          dangerouslySetInnerHTML={{ __html: renderedContent }}
        />
      </div>
    )
  }
)

LetterRenderer.displayName = 'LetterRenderer'

export default LetterRenderer
