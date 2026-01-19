import re
import uuid
import zipfile
from io import BytesIO
from typing import Optional, List, Dict, Any, Tuple
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete
from sqlalchemy.orm import selectinload

from app.models.letter_template import LetterTemplate
from app.schemas.letter_template import (
    LetterTemplateCreate,
    LetterTemplateUpdate,
    LetterTemplateResponse,
    LetterTemplateListResponse,
    LetterGenerateRequest,
    LetterGenerateResponse,
    LetterPreviewRequest,
    LetterPreviewResponse,
    TableColumnsResponse,
    TableColumnInfo,
    Placeholder,
    PlaceholderType,
)
from app.services.metabase import MetabaseService

# Import reportlab for PDF generation
from reportlab.lib.pagesizes import A4, letter, legal
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# In-memory storage for generated files (in production, use Redis or file storage)
_generated_files: Dict[str, Tuple[bytes, str, str, datetime]] = {}


class LetterService:
    """Service for managing letter templates and generating letters."""

    # Placeholder pattern: @{placeholder_name}
    PLACEHOLDER_PATTERN = re.compile(r'@\{([^}]+)\}')

    def __init__(self, db: AsyncSession):
        self.db = db
        self.metabase = MetabaseService()

    # ==================== Template CRUD ====================

    async def get_templates(self, include_archived: bool = False) -> List[LetterTemplateListResponse]:
        """Get all letter templates."""
        query = select(LetterTemplate)
        if not include_archived:
            query = query.where(LetterTemplate.is_archived == False)
        query = query.order_by(LetterTemplate.created_at.desc())

        result = await self.db.execute(query)
        templates = result.scalars().all()

        return [
            LetterTemplateListResponse(
                id=t.id,
                name=t.name,
                description=t.description,
                table_name=t.table_name,
                placeholder_count=len(t.placeholders) if t.placeholders else 0,
                is_archived=t.is_archived,
                created_at=t.created_at,
                updated_at=t.updated_at,
            )
            for t in templates
        ]

    async def get_template(self, template_id: int) -> Optional[LetterTemplateResponse]:
        """Get a single template by ID."""
        query = select(LetterTemplate).where(LetterTemplate.id == template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return None

        return LetterTemplateResponse(
            id=template.id,
            name=template.name,
            description=template.description,
            content=template.content,
            blocks=template.blocks or [],
            style=template.style or {},
            database_id=template.database_id,
            table_id=template.table_id,
            table_name=template.table_name,
            placeholders=template.placeholders or [],
            page_settings=template.page_settings or {},
            header_footer=template.header_footer,
            is_archived=template.is_archived,
            created_at=template.created_at,
            updated_at=template.updated_at,
        )

    async def create_template(self, data: LetterTemplateCreate) -> LetterTemplateResponse:
        """Create a new letter template."""
        # Detect placeholders in content
        placeholders = self._detect_placeholders(data.content)

        # Merge with user-provided placeholders (for type/scope info)
        if data.placeholders:
            placeholders = self._merge_placeholders(placeholders, data.placeholders)

        # Convert blocks to serializable format
        blocks_data = []
        if data.blocks:
            blocks_data = [
                b.model_dump() if hasattr(b, 'model_dump') else b
                for b in data.blocks
            ]

        template = LetterTemplate(
            name=data.name,
            description=data.description,
            content=data.content,
            blocks=blocks_data,
            style=data.style.model_dump() if data.style else {},
            database_id=data.database_id,
            table_id=data.table_id,
            table_name=data.table_name,
            placeholders=[p.model_dump() if hasattr(p, 'model_dump') else p for p in placeholders],
            page_settings=data.page_settings.model_dump() if data.page_settings else {
                "size": "A4",
                "orientation": "portrait",
                "margins": {"top": 40, "right": 40, "bottom": 40, "left": 40}
            },
            header_footer=data.header_footer.model_dump() if data.header_footer else None,
        )

        self.db.add(template)
        await self.db.commit()
        await self.db.refresh(template)

        return await self.get_template(template.id)

    async def update_template(self, template_id: int, data: LetterTemplateUpdate) -> Optional[LetterTemplateResponse]:
        """Update a letter template."""
        query = select(LetterTemplate).where(LetterTemplate.id == template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return None

        update_data = data.model_dump(exclude_unset=True)
        print(f"update_data keys: {update_data.keys()}")
        if 'header_footer' in update_data:
            print(f"header_footer type: {type(update_data['header_footer'])}, value: {str(update_data['header_footer'])[:200]}")

        # If content is updated, re-detect placeholders
        if 'content' in update_data:
            detected = self._detect_placeholders(update_data['content'])
            # Merge with existing placeholder metadata
            existing = template.placeholders or []
            update_data['placeholders'] = self._merge_placeholders(detected, existing)

        # Convert Pydantic models to dicts - handle both Pydantic models and plain dicts
        def to_dict(obj):
            if obj is None:
                return None
            if hasattr(obj, 'model_dump'):
                return obj.model_dump()
            if isinstance(obj, dict):
                return obj
            return obj

        if 'style' in update_data and update_data['style']:
            update_data['style'] = to_dict(update_data['style'])
        if 'page_settings' in update_data and update_data['page_settings']:
            update_data['page_settings'] = to_dict(update_data['page_settings'])
        if 'header_footer' in update_data and update_data['header_footer'] is not None:
            update_data['header_footer'] = to_dict(update_data['header_footer'])
        if 'placeholders' in update_data and update_data['placeholders']:
            update_data['placeholders'] = [
                to_dict(p) for p in update_data['placeholders']
            ]
        if 'blocks' in update_data and update_data['blocks']:
            update_data['blocks'] = [
                to_dict(b) for b in update_data['blocks']
            ]

        for key, value in update_data.items():
            setattr(template, key, value)

        await self.db.commit()
        await self.db.refresh(template)

        return await self.get_template(template.id)

    async def delete_template(self, template_id: int) -> bool:
        """Delete a letter template."""
        query = delete(LetterTemplate).where(LetterTemplate.id == template_id)
        result = await self.db.execute(query)
        await self.db.commit()
        return result.rowcount > 0

    async def duplicate_template(self, template_id: int, new_name: Optional[str] = None) -> Optional[LetterTemplateResponse]:
        """Duplicate a letter template."""
        query = select(LetterTemplate).where(LetterTemplate.id == template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return None

        new_template = LetterTemplate(
            name=new_name or f"{template.name} (Copy)",
            description=template.description,
            content=template.content,
            blocks=template.blocks,
            style=template.style,
            database_id=template.database_id,
            table_id=template.table_id,
            table_name=template.table_name,
            placeholders=template.placeholders,
            page_settings=template.page_settings,
            header_footer=template.header_footer,
        )

        self.db.add(new_template)
        await self.db.commit()
        await self.db.refresh(new_template)

        return await self.get_template(new_template.id)

    # ==================== Placeholder Detection ====================

    def _detect_placeholders(self, content: str) -> List[Dict[str, Any]]:
        """Detect all placeholders in content."""
        matches = self.PLACEHOLDER_PATTERN.findall(content)
        seen = set()
        placeholders = []

        for match in matches:
            if match not in seen:
                seen.add(match)
                placeholders.append({
                    "name": match,
                    "type": "database",  # Default to database, user can change to manual
                    "column": match,     # Assume column name matches placeholder
                    "scope": None,
                })

        return placeholders

    def _merge_placeholders(
        self,
        detected: List[Dict[str, Any]],
        existing: List[Any]
    ) -> List[Dict[str, Any]]:
        """Merge detected placeholders with existing metadata."""
        existing_map = {}
        for p in existing:
            if isinstance(p, dict):
                existing_map[p.get('name')] = p
            elif hasattr(p, 'name'):
                existing_map[p.name] = p.model_dump() if hasattr(p, 'model_dump') else vars(p)

        merged = []
        for d in detected:
            name = d['name']
            if name in existing_map:
                # Keep existing metadata (type, scope, etc.)
                merged.append({**d, **existing_map[name]})
            else:
                merged.append(d)

        return merged

    # ==================== Table Columns ====================

    async def get_template_columns(self, template_id: int) -> Optional[TableColumnsResponse]:
        """Get columns for a template's configured table."""
        template = await self.get_template(template_id)
        if not template or not template.database_id or not template.table_id:
            return None

        return await self.get_table_columns(template.database_id, template.table_id)

    async def get_table_columns(self, database_id: int, table_id: int) -> Optional[TableColumnsResponse]:
        """Get columns for a specific table."""
        try:
            metadata = await self.metabase.get_database_metadata(database_id)
            tables = metadata.get('tables', [])

            for table in tables:
                if table.get('id') == table_id:
                    columns = []
                    for field in table.get('fields', []):
                        columns.append(TableColumnInfo(
                            name=field.get('name', ''),
                            display_name=field.get('display_name', field.get('name', '')),
                            type=field.get('base_type', 'text'),
                        ))

                    return TableColumnsResponse(
                        database_id=database_id,
                        table_id=table_id,
                        table_name=table.get('name', ''),
                        columns=columns,
                    )

            return None
        except Exception as e:
            print(f"Error fetching table columns: {e}")
            return None

    # ==================== Letter Preview ====================

    async def preview_letter(self, data: LetterPreviewRequest) -> Optional[LetterPreviewResponse]:
        """Generate a preview of the letter with sample data."""
        template = await self.get_template(data.template_id)
        if not template:
            return None

        content = template.content
        employee_data = None

        # If we have a data source and sample employee ID, fetch data
        if template.database_id and template.table_id and data.sample_employee_id:
            employee_data = await self._fetch_employee_data(
                template.database_id,
                template.table_id,
                data.id_column,
                data.sample_employee_id
            )

            if employee_data:
                content = self._replace_placeholders(
                    content,
                    template.placeholders,
                    employee_data,
                    {v.placeholder_name: v.value for v in (data.manual_values or [])}
                )

        return LetterPreviewResponse(
            content=content,
            employee_data=employee_data,
        )

    # ==================== Letter Generation ====================

    async def generate_letters(self, data: LetterGenerateRequest) -> LetterGenerateResponse:
        """Generate letters (single or bulk)."""
        query = select(LetterTemplate).where(LetterTemplate.id == data.template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return LetterGenerateResponse(
                success=False,
                message="Template not found",
            )

        # Check if database is configured
        if not template.database_id:
            return LetterGenerateResponse(
                success=False,
                message="No database configured for this template. Please select a data source in the Letter Builder.",
            )

        print(f"Generating letters - database_id: {template.database_id}, table_id: {template.table_id}")
        print(f"Template placeholders: {template.placeholders}")
        print(f"Template content length: {len(template.content or '')}")

        # Prepare global manual values
        global_values = {}
        if data.global_values:
            global_values = {v.placeholder_name: v.value for v in data.global_values}

        # Prepare per-employee manual values
        per_emp_values = {}
        if data.per_employee_values:
            for pev in data.per_employee_values:
                per_emp_values[pev.employee_id] = {
                    v.placeholder_name: v.value for v in pev.values
                }

        if data.mode == "single":
            # Single letter generation
            if not data.employee_id:
                return LetterGenerateResponse(
                    success=False,
                    message="Employee ID is required for single mode",
                )

            employee_data = await self._fetch_employee_data(
                template.database_id,
                template.table_id,
                data.id_column,
                data.employee_id
            )

            if not employee_data:
                return LetterGenerateResponse(
                    success=False,
                    message=f"Employee with ID '{data.employee_id}' not found",
                )

            # Merge manual values
            manual_values = {**global_values, **per_emp_values.get(data.employee_id, {})}

            # Generate PDF
            pdf_bytes = self._generate_pdf(
                template.content,
                template.placeholders,
                template.style or {},
                template.page_settings or {},
                employee_data,
                manual_values,
            )

            # Store generated file
            job_id = str(uuid.uuid4())
            filename = f"letter_{data.employee_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            _generated_files[job_id] = (pdf_bytes, filename, "application/pdf", datetime.now())

            return LetterGenerateResponse(
                success=True,
                message="Letter generated successfully",
                job_id=job_id,
                download_url=f"/api/v1/letters/generate/{job_id}/download",
                letter_count=1,
            )

        else:
            # Bulk letter generation
            if not data.employee_ids:
                return LetterGenerateResponse(
                    success=False,
                    message="Employee IDs are required for bulk mode",
                )

            # Create ZIP with all letters
            zip_buffer = BytesIO()
            letter_count = 0

            with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
                for emp_id in data.employee_ids:
                    employee_data = await self._fetch_employee_data(
                        template.database_id,
                        template.table_id,
                        data.id_column,
                        emp_id
                    )

                    if employee_data:
                        # Merge manual values
                        manual_values = {**global_values, **per_emp_values.get(emp_id, {})}

                        # Generate PDF
                        pdf_bytes = self._generate_pdf(
                            template.content,
                            template.placeholders,
                            template.style or {},
                            template.page_settings or {},
                            employee_data,
                            manual_values,
                        )

                        # Add to ZIP
                        filename = f"letter_{emp_id}.pdf"
                        zip_file.writestr(filename, pdf_bytes)
                        letter_count += 1

            zip_buffer.seek(0)
            zip_bytes = zip_buffer.getvalue()

            # Store generated file
            job_id = str(uuid.uuid4())
            filename = f"letters_bulk_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
            _generated_files[job_id] = (zip_bytes, filename, "application/zip", datetime.now())

            return LetterGenerateResponse(
                success=True,
                message=f"Generated {letter_count} letters successfully",
                job_id=job_id,
                download_url=f"/api/v1/letters/generate/{job_id}/download",
                letter_count=letter_count,
            )

    async def get_generated_file(self, job_id: str) -> Optional[Tuple[bytes, str, str]]:
        """Get a generated file by job ID."""
        if job_id not in _generated_files:
            return None

        file_data, filename, content_type, created_at = _generated_files[job_id]

        # Clean up old files (older than 1 hour)
        now = datetime.now()
        expired_keys = [
            k for k, v in _generated_files.items()
            if (now - v[3]).total_seconds() > 3600
        ]
        for k in expired_keys:
            del _generated_files[k]

        return file_data, filename, content_type

    # ==================== Helper Methods ====================

    async def _fetch_employee_data(
        self,
        database_id: int,
        table_id: Optional[int],
        id_column: str,
        employee_id: str
    ) -> Optional[Dict[str, Any]]:
        """Fetch employee data from Metabase.

        If table_id is provided, uses that specific table.
        Otherwise, finds the table containing the id_column.
        """
        try:
            # Get table name from metadata
            metadata = await self.metabase.get_database_metadata(database_id)
            tables = metadata.get('tables', [])
            table_name = None

            if table_id:
                # Use specific table
                for table in tables:
                    if table.get('id') == table_id:
                        table_name = table.get('name')
                        break
            else:
                # Find table containing the id_column
                for table in tables:
                    fields = table.get('fields', [])
                    for field in fields:
                        if field.get('name') == id_column:
                            table_name = table.get('name')
                            break
                    if table_name:
                        break

            if not table_name:
                print(f"Could not find table with column: {id_column}")
                return None

            print(f"Querying table: {table_name}, id_column: {id_column}, employee_id: {employee_id}")

            # Execute query to fetch employee data
            # Try numeric first, then string
            try:
                emp_id_value = int(employee_id)
                query = f'SELECT * FROM "{table_name}" WHERE "{id_column}" = {emp_id_value} LIMIT 1'
            except ValueError:
                query = f"SELECT * FROM \"{table_name}\" WHERE \"{id_column}\" = '{employee_id}' LIMIT 1"

            print(f"Executing query: {query}")
            result = await self.metabase.execute_native_query(database_id, query)

            if result and 'data' in result:
                rows = result['data'].get('rows', [])
                cols = result['data'].get('cols', [])

                print(f"Query result - rows: {len(rows)}, cols: {len(cols)}")

                if rows and cols:
                    # Convert to dict
                    column_names = [c.get('name', f'col_{i}') for i, c in enumerate(cols)]
                    data = dict(zip(column_names, rows[0]))
                    print(f"Employee data keys: {list(data.keys())}")
                    return data

            return None
        except Exception as e:
            import traceback
            print(f"Error fetching employee data: {e}")
            print(traceback.format_exc())
            return None

    def _replace_placeholders(
        self,
        content: str,
        placeholders: List[Dict[str, Any]],
        employee_data: Dict[str, Any],
        manual_values: Dict[str, str]
    ) -> str:
        """Replace placeholders in content with actual values.

        Supports multiple placeholder formats:
        1. @{name} - original format
        2. <span data-placeholder="name">[Display Name]</span> - HTML format from editor
        3. [Display Name] - simplified display format
        """
        import re
        result = content

        print(f"_replace_placeholders called with {len(placeholders)} placeholders")
        print(f"Employee data keys: {list(employee_data.keys())}")
        print(f"Manual values: {manual_values}")

        for placeholder in placeholders:
            name = placeholder.get('name', '')
            p_type = placeholder.get('type', 'database')
            column = placeholder.get('column', name)

            # Get the value based on placeholder type
            if p_type == 'database':
                # Try column name first, then placeholder name
                value = employee_data.get(column)
                if value is None:
                    value = employee_data.get(name)
                if value is None:
                    value = ''
                value = str(value)
                print(f"Placeholder '{name}' (column: {column}) -> database value: '{value}'")
            else:
                value = manual_values.get(name, '')
                print(f"Placeholder '{name}' -> manual value: '{value}'")

            # Pattern 1: @{name} format
            pattern1 = f"@{{{name}}}"
            if pattern1 in result:
                print(f"  Replacing pattern1: {pattern1}")
                result = result.replace(pattern1, value)

            # Pattern 2: HTML span with data-placeholder attribute
            # Match: <span ... data-placeholder="name" ...>[any text]</span>
            # Use a more flexible regex that handles various attribute orders and styles
            html_pattern = re.compile(
                rf'<span[^>]*\bdata-placeholder\s*=\s*["\']?{re.escape(name)}["\']?[^>]*>.*?</span>',
                re.IGNORECASE | re.DOTALL
            )
            if html_pattern.search(result):
                print(f"  Replacing pattern2 (HTML span) for: {name}")
                result = html_pattern.sub(value, result)

            # Pattern 3: [Display Name] format (convert name to display format)
            display_name = name.replace('_', ' ').title()
            pattern3 = f"[{display_name}]"
            if pattern3 in result:
                print(f"  Replacing pattern3: {pattern3}")
                result = result.replace(pattern3, value)

        return result

    def _generate_pdf(
        self,
        content: str,
        placeholders: List[Dict[str, Any]],
        style: Dict[str, Any],
        page_settings: Dict[str, Any],
        employee_data: Dict[str, Any],
        manual_values: Dict[str, str],
    ) -> bytes:
        """Generate a PDF letter."""
        print(f"=== _generate_pdf called ===")
        print(f"Original content (first 500 chars): {content[:500] if content else 'EMPTY'}")
        print(f"Placeholders: {placeholders}")
        print(f"Employee data: {employee_data}")

        # Replace placeholders
        final_content = self._replace_placeholders(
            content, placeholders, employee_data, manual_values
        )
        print(f"After placeholder replacement (first 500 chars): {final_content[:500] if final_content else 'EMPTY'}")

        # Get page size
        page_size_map = {
            'A4': A4,
            'Letter': letter,
            'Legal': legal,
        }
        page_size = page_size_map.get(page_settings.get('size', 'A4'), A4)

        # Handle orientation
        if page_settings.get('orientation') == 'landscape':
            page_size = (page_size[1], page_size[0])

        # Get margins
        margins = page_settings.get('margins', {})
        top_margin = margins.get('top', 40) * mm / 10
        right_margin = margins.get('right', 40) * mm / 10
        bottom_margin = margins.get('bottom', 40) * mm / 10
        left_margin = margins.get('left', 40) * mm / 10

        # Create PDF
        buffer = BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=page_size,
            topMargin=top_margin,
            rightMargin=right_margin,
            bottomMargin=bottom_margin,
            leftMargin=left_margin,
        )

        # Map text alignment
        alignment_map = {
            'left': TA_LEFT,
            'center': TA_CENTER,
            'right': TA_RIGHT,
            'justify': TA_JUSTIFY,
        }

        # Create paragraph style
        para_style = ParagraphStyle(
            'LetterStyle',
            fontSize=style.get('fontSize', 12),
            leading=style.get('fontSize', 12) * style.get('lineHeight', 1.6),
            alignment=alignment_map.get(style.get('textAlign', 'left'), TA_LEFT),
            textColor=style.get('color', '#000000'),
            fontName='Helvetica',
        )

        # Handle bold/italic
        font_name = 'Helvetica'
        if style.get('fontWeight') in ['bold', '700', '800', '900']:
            if style.get('fontStyle') == 'italic':
                font_name = 'Helvetica-BoldOblique'
            else:
                font_name = 'Helvetica-Bold'
        elif style.get('fontStyle') == 'italic':
            font_name = 'Helvetica-Oblique'

        para_style.fontName = font_name

        # Build story (content)
        story = []

        # Convert HTML content to ReportLab-compatible format
        processed_content = self._html_to_reportlab(final_content)
        print(f"Processed content for PDF: {processed_content[:500]}...")

        # Split content by paragraphs and add to story
        paragraphs = processed_content.split('\n')
        for para in paragraphs:
            if para.strip():
                try:
                    # Try to create paragraph - if it fails due to HTML issues, escape it
                    story.append(Paragraph(para, para_style))
                except Exception as e:
                    print(f"Warning: Paragraph parsing failed for: {para[:100]}... Error: {e}")
                    # Escape any remaining HTML and try again
                    safe_para = para.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
                    story.append(Paragraph(safe_para, para_style))
            else:
                story.append(Spacer(1, style.get('fontSize', 12) * 0.5))

        # Build PDF
        try:
            doc.build(story)
        except Exception as e:
            print(f"Error building PDF: {e}")
            import traceback
            print(traceback.format_exc())
            raise

        buffer.seek(0)

        return buffer.getvalue()

    def _html_to_reportlab(self, html_content: str) -> str:
        """Convert HTML content from the editor to ReportLab-compatible format.

        ReportLab's Paragraph supports limited HTML:
        - <b>, <i>, <u>, <strike> for formatting
        - <br/> for line breaks
        - <font> for font attributes
        """
        import re
        from html import unescape

        result = html_content

        # First, handle any remaining placeholder spans that weren't replaced
        # These show up as <span class="placeholder-tag" ... data-placeholder="name">[Display Name]</span>
        # Extract just the display name text from these
        placeholder_span_pattern = re.compile(
            r'<span[^>]*class=["\']?placeholder-tag["\']?[^>]*>\s*\[([^\]]+)\]\s*</span>',
            re.IGNORECASE | re.DOTALL
        )
        result = placeholder_span_pattern.sub(r'[\1]', result)

        # Also handle any span with data-placeholder that wasn't replaced
        # Replace with empty string or placeholder indicator
        data_placeholder_pattern = re.compile(
            r'<span[^>]*data-placeholder=["\'][^"\']+["\'][^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        result = data_placeholder_pattern.sub('[N/A]', result)

        # First, unescape HTML entities
        result = unescape(result)

        # Replace &nbsp; with regular space
        result = result.replace('&nbsp;', ' ')
        result = result.replace('\u00a0', ' ')  # Non-breaking space unicode

        # Convert <br> and <br/> to newlines
        result = re.sub(r'<br\s*/?>', '\n', result, flags=re.IGNORECASE)

        # Convert <div> blocks to paragraphs (add newline before/after)
        result = re.sub(r'<div[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</div>', '\n', result, flags=re.IGNORECASE)

        # Convert <p> blocks to paragraphs
        result = re.sub(r'<p[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</p>', '\n', result, flags=re.IGNORECASE)

        # Handle lists - convert to simple text format
        result = re.sub(r'<ul[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</ul>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'<ol[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</ol>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'<li[^>]*>', '• ', result, flags=re.IGNORECASE)
        result = re.sub(r'</li>', '\n', result, flags=re.IGNORECASE)

        # Convert common formatting tags to ReportLab format
        # Bold: <strong> or <b> -> <b>
        result = re.sub(r'<strong[^>]*>', '<b>', result, flags=re.IGNORECASE)
        result = re.sub(r'</strong>', '</b>', result, flags=re.IGNORECASE)

        # Italic: <em> -> <i>
        result = re.sub(r'<em[^>]*>', '<i>', result, flags=re.IGNORECASE)
        result = re.sub(r'</em>', '</i>', result, flags=re.IGNORECASE)

        # Underline stays as <u>
        result = re.sub(r'<u[^>]*>', '<u>', result, flags=re.IGNORECASE)

        # Strikethrough: <s>, <del>, <strike> -> <strike>
        result = re.sub(r'<(s|del)[^>]*>', '<strike>', result, flags=re.IGNORECASE)
        result = re.sub(r'</(s|del)>', '</strike>', result, flags=re.IGNORECASE)

        # Remove span tags with styles (keeping content) - these are styling spans
        result = re.sub(r'<span[^>]*>', '', result, flags=re.IGNORECASE)
        result = re.sub(r'</span>', '', result, flags=re.IGNORECASE)

        # Remove any remaining HTML tags we don't support
        # Keep: b, i, u, strike, br, font
        def remove_unsupported_tags(match):
            tag = match.group(1).lower()
            if tag in ['b', 'i', 'u', 'strike', 'br', 'font', '/b', '/i', '/u', '/strike', '/font']:
                return match.group(0)
            return ''

        result = re.sub(r'<(/?\w+)[^>]*>', remove_unsupported_tags, result)

        # Clean up multiple consecutive newlines
        result = re.sub(r'\n{3,}', '\n\n', result)

        # Trim leading/trailing whitespace from lines but preserve paragraph breaks
        lines = result.split('\n')
        result = '\n'.join(line.strip() for line in lines)

        # Final cleanup - remove leading/trailing newlines
        result = result.strip()

        return result
