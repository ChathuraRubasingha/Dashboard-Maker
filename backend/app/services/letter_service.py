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
from app.models.letterhead import Letterhead
from app.models.custom_placeholder import CustomPlaceholder
from app.schemas.letter_template import (
    LetterTemplateCreate,
    LetterTemplateUpdate,
    LetterTemplateResponse,
    LetterTemplateListResponse,
    LetterGenerateRequest,
    LetterGenerateResponse,
    LetterPreviewRequest,
    LetterPreviewResponse,
    LetterPdfPreviewRequest,
    LetterPdfPreviewResponse,
    TableColumnsResponse,
    TableColumnInfo,
    VisualizationColumnsResponse,
    Placeholder,
    PlaceholderType,
)
from app.services.metabase import MetabaseService
from app.models.visualization import Visualization

# Import reportlab for PDF generation
from reportlab.lib.pagesizes import A4, letter, legal
from reportlab.lib.units import mm, inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image as RLImage, Table, TableStyle
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_LEFT, TA_CENTER, TA_RIGHT, TA_JUSTIFY
from reportlab.lib.colors import HexColor, black
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
import base64

# WeasyPrint for HTML-to-PDF rendering (exact match with browser)
try:
    from weasyprint import HTML, CSS
    WEASYPRINT_AVAILABLE = True
except ImportError:
    WEASYPRINT_AVAILABLE = False
    print("WeasyPrint not available, falling back to ReportLab for PDF generation")

# pdf2image for converting PDF to PNG (clean preview without viewer chrome)
try:
    from pdf2image import convert_from_bytes
    PDF2IMAGE_AVAILABLE = True
except ImportError:
    PDF2IMAGE_AVAILABLE = False
    print("pdf2image not available, image preview will fall back to PDF")

# File-based storage for generated files (survives server restarts)
import tempfile
import os
import json

# Directory for storing generated files
_GENERATED_FILES_DIR = os.path.join(tempfile.gettempdir(), 'letter_generated_files')
os.makedirs(_GENERATED_FILES_DIR, exist_ok=True)

def _get_file_path(job_id: str, extension: str = None) -> str:
    """Get the file path for a job ID."""
    # If extension not provided, look for any file with this job_id
    if extension:
        return os.path.join(_GENERATED_FILES_DIR, f"{job_id}{extension}")
    # Default to looking for the file without extension check
    return os.path.join(_GENERATED_FILES_DIR, f"{job_id}.data")

def _get_metadata_path(job_id: str) -> str:
    """Get the metadata path for a job ID."""
    return os.path.join(_GENERATED_FILES_DIR, f"{job_id}.json")

def _store_generated_file(job_id: str, file_data: bytes, filename: str, content_type: str):
    """Store a generated file to disk."""
    # Use .data extension for binary data
    file_path = os.path.join(_GENERATED_FILES_DIR, f"{job_id}.data")
    metadata_path = _get_metadata_path(job_id)

    # Write the file data
    with open(file_path, 'wb') as f:
        f.write(file_data)

    # Write metadata
    metadata = {
        'filename': filename,
        'content_type': content_type,
        'created_at': datetime.now().isoformat(),
    }
    with open(metadata_path, 'w') as f:
        json.dump(metadata, f)

    print(f"[DEBUG] Stored file to disk: {file_path} ({len(file_data)} bytes)")

def _retrieve_generated_file(job_id: str) -> Optional[Tuple[bytes, str, str]]:
    """Retrieve a generated file from disk."""
    file_path = os.path.join(_GENERATED_FILES_DIR, f"{job_id}.data")
    metadata_path = _get_metadata_path(job_id)

    print(f"[DEBUG] Looking for file: {file_path}")

    if not os.path.exists(file_path) or not os.path.exists(metadata_path):
        print(f"[DEBUG] File not found: exists={os.path.exists(file_path)}, metadata_exists={os.path.exists(metadata_path)}")
        return None

    # Check if file is expired (older than 1 hour)
    try:
        with open(metadata_path, 'r') as f:
            metadata = json.load(f)

        created_at = datetime.fromisoformat(metadata['created_at'])
        if (datetime.now() - created_at).total_seconds() > 3600:
            # Clean up expired files
            os.remove(file_path)
            os.remove(metadata_path)
            print(f"[DEBUG] File expired and cleaned up")
            return None

        # Read file data
        with open(file_path, 'rb') as f:
            file_data = f.read()

        print(f"[DEBUG] Retrieved file: {metadata['filename']} ({len(file_data)} bytes)")
        return file_data, metadata['filename'], metadata['content_type']
    except Exception as e:
        print(f"[DEBUG] Error retrieving file: {e}")
        return None

# Legacy in-memory storage (kept for backward compatibility during transition)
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

        data_source_type_val = getattr(template, 'data_source_type', None) or 'table'
        visualization_id_val = getattr(template, 'visualization_id', None)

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
            data_source_type=data_source_type_val,
            visualization_id=visualization_id_val,
            placeholders=template.placeholders or [],
            page_settings=template.page_settings or {},
            header_footer=template.header_footer,
            is_archived=template.is_archived,
            created_at=template.created_at,
            updated_at=template.updated_at,
        )

    async def create_template(self, data: LetterTemplateCreate) -> LetterTemplateResponse:
        """Create a new letter template."""
        # Fetch column names from data source
        data_source_type = data.data_source_type.value if data.data_source_type else 'table'
        column_names = await self._get_column_names(
            data.database_id,
            data.table_id,
            data.visualization_id,
            data_source_type
        )

        # Detect placeholders in content
        placeholders = self._detect_placeholders(data.content, column_names)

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
            data_source_type=data.data_source_type.value if data.data_source_type else 'table',
            visualization_id=data.visualization_id,
            placeholders=[p.model_dump() if hasattr(p, 'model_dump') else p for p in placeholders],
            page_settings=data.page_settings.model_dump() if data.page_settings else {
                "size": "A4",
                "orientation": "portrait",
                "margins": {"top": 40, "right": 40, "bottom": 40, "left": 40}
            },
            header_footer=data.header_footer.model_dump() if data.header_footer else None,
        )

        self.db.add(template)
        await self.db.flush()
        template_id = template.id
        await self.db.commit()

        return await self.get_template(template_id)

    async def update_template(self, template_id: int, data: LetterTemplateUpdate) -> Optional[LetterTemplateResponse]:
        """Update a letter template."""
        query = select(LetterTemplate).where(LetterTemplate.id == template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return None

        update_data = data.model_dump(exclude_unset=True)

        # If content is updated, re-detect placeholders
        if 'content' in update_data:
            # Fetch column names from data source (use updated values if provided, otherwise existing)
            data_source_type = (update_data.get('data_source_type') or template.data_source_type or 'table')
            database_id = update_data.get('database_id') or template.database_id
            table_id = update_data.get('table_id') or template.table_id
            visualization_id = update_data.get('visualization_id') or template.visualization_id

            column_names = await self._get_column_names(
                database_id,
                table_id,
                visualization_id,
                data_source_type
            )

            detected = self._detect_placeholders(update_data['content'], column_names)
            # Merge with placeholder metadata from frontend (if provided) or existing DB placeholders
            # IMPORTANT: Use frontend placeholders if provided, as they have the latest metadata
            existing = update_data.get('placeholders', template.placeholders) or []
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
        # Convert data_source_type enum to string value
        if 'data_source_type' in update_data and update_data['data_source_type'] is not None:
            ds_type = update_data['data_source_type']
            if hasattr(ds_type, 'value'):
                update_data['data_source_type'] = ds_type.value

        for key, value in update_data.items():
            setattr(template, key, value)

        await self.db.flush()
        template_id = template.id
        await self.db.commit()

        return await self.get_template(template_id)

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
            data_source_type=getattr(template, 'data_source_type', None) or 'table',
            visualization_id=getattr(template, 'visualization_id', None),
            placeholders=template.placeholders,
            page_settings=template.page_settings,
            header_footer=template.header_footer,
        )

        self.db.add(new_template)
        await self.db.flush()
        new_template_id = new_template.id
        await self.db.commit()

        return await self.get_template(new_template_id)

    # ==================== Placeholder Detection ====================

    async def _get_column_names(self, database_id: Optional[int], table_id: Optional[int],
                                 visualization_id: Optional[int], data_source_type: str) -> List[str]:
        """Fetch column names from table or visualization."""
        try:
            if data_source_type == 'visualization' and visualization_id:
                viz_cols = await self.get_visualization_columns(visualization_id)
                return [col.name for col in viz_cols.columns] if viz_cols else []
            elif data_source_type == 'table' and database_id and table_id:
                table_cols = await self.get_table_columns(database_id, table_id)
                return [col.name for col in table_cols.columns] if table_cols else []
        except Exception as e:
            print(f"Error fetching column names: {e}")
        return []

    def _detect_placeholders(self, content: str, table_columns: List[str] = None) -> List[Dict[str, Any]]:
        """Detect all placeholders in content."""
        matches = self.PLACEHOLDER_PATTERN.findall(content)
        seen = set()
        placeholders = []
        table_columns_set = set(table_columns) if table_columns else set()

        for match in matches:
            if match not in seen:
                seen.add(match)
                is_column = match in table_columns_set
                placeholders.append({
                    "name": match,
                    "type": "database" if is_column else "manual",
                    "column": match if is_column else None,
                    "scope": None if is_column else "global",
                })

        return placeholders

    def _merge_placeholders(
        self,
        detected: List[Dict[str, Any]],
        existing: List[Any]
    ) -> List[Dict[str, Any]]:
        """Merge detected placeholders with existing metadata, preferring existing."""
        existing_map = {}
        for p in existing:
            if isinstance(p, dict):
                existing_map[p.get('name')] = p
            elif hasattr(p, 'name'):
                existing_map[p.name] = p.model_dump() if hasattr(p, 'model_dump') else vars(p)

        merged = {}

        # First, add all existing placeholders (preserves metadata)
        for name, p in existing_map.items():
            merged[name] = p

        # Then add newly detected placeholders (only if not already in existing)
        for d in detected:
            name = d['name']
            if name not in merged:
                merged[name] = d

        return list(merged.values())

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

    async def get_visualization_columns(self, visualization_id: int) -> Optional[VisualizationColumnsResponse]:
        """Get columns from a visualization's query result with custom labels applied."""
        try:
            # Get visualization from database with customization relationship
            query = select(Visualization).options(
                selectinload(Visualization.customization)
            ).where(Visualization.id == visualization_id)
            result = await self.db.execute(query)
            visualization = result.scalar_one_or_none()

            if not visualization:
                return None

            # Get custom labels from visualization customization (relationship)
            custom_labels = {}
            if visualization.customization:
                # customization is a VisualizationCustomization object
                labels = visualization.customization.custom_labels
                if labels and isinstance(labels, dict):
                    custom_labels = labels

            # Execute the visualization query to get column info
            columns = await self._get_visualization_result_columns(visualization, custom_labels)

            return VisualizationColumnsResponse(
                visualization_id=visualization_id,
                visualization_name=visualization.name,
                columns=columns,
            )
        except Exception as e:
            print(f"Error fetching visualization columns: {e}")
            import traceback
            print(traceback.format_exc())
            return None

    async def _get_visualization_result_columns(
        self,
        visualization: Visualization,
        custom_labels: Dict[str, str] = None
    ) -> List[TableColumnInfo]:
        """Execute a visualization query and extract column information.

        Args:
            visualization: The visualization object
            custom_labels: Optional dict mapping column names to custom display names
        """
        result = None
        custom_labels = custom_labels or {}

        try:
            # Method 1: Execute via Metabase question ID (if linked)
            if visualization.metabase_question_id:
                result = await self.metabase.execute_question(visualization.metabase_question_id)

            # Method 2: Execute stored MBQL query
            elif visualization.query_type == "mbql" and visualization.mbql_query and visualization.database_id:
                stored_query = visualization.mbql_query
                if isinstance(stored_query, dict):
                    database_id = stored_query.get("database", visualization.database_id)
                    query_data = stored_query.get("query", stored_query)
                else:
                    database_id = visualization.database_id
                    query_data = stored_query

                # Add LIMIT 1 to just get column info without fetching all data
                if isinstance(query_data, dict):
                    query_data = {**query_data, "limit": 1}

                result = await self.metabase.execute_mbql_query(database_id, query_data)

            # Method 3: Execute stored native SQL query
            elif visualization.query_type == "native" and visualization.native_query and visualization.database_id:
                # Wrap query with LIMIT 1 to just get column info
                sql = f"SELECT * FROM ({visualization.native_query}) AS subquery LIMIT 1"
                result = await self.metabase.execute_native_query(visualization.database_id, sql)

            if not result or "data" not in result:
                return []

            # Extract column info from result
            cols = result["data"].get("cols", [])
            columns = []
            for col in cols:
                col_name = col.get("name", "")
                # Use custom label if available, otherwise use default display_name
                display_name = custom_labels.get(col_name) or col.get("display_name", col_name)
                columns.append(TableColumnInfo(
                    name=col_name,
                    display_name=display_name,
                    type=col.get("base_type", "type/Text"),
                ))

            return columns
        except Exception as e:
            print(f"Error getting visualization result columns: {e}")
            import traceback
            print(traceback.format_exc())
            return []

    async def _fetch_all_visualization_data(
        self,
        visualization_id: int,
        limit: int = 100
    ) -> List[Dict[str, Any]]:
        """Fetch all data from a visualization (for dropdown population).

        This executes the visualization query and returns all results.
        """
        try:
            # Get visualization from database
            query = select(Visualization).where(Visualization.id == visualization_id)
            result = await self.db.execute(query)
            visualization = result.scalar_one_or_none()

            if not visualization:
                print(f"[_fetch_all_visualization_data] Visualization {visualization_id} not found")
                return []

            # Execute the visualization query
            query_result = None

            if visualization.metabase_question_id:
                query_result = await self.metabase.execute_question(visualization.metabase_question_id)
            elif visualization.query_type == "mbql" and visualization.mbql_query and visualization.database_id:
                stored_query = visualization.mbql_query
                if isinstance(stored_query, dict):
                    database_id = stored_query.get("database", visualization.database_id)
                    query_data = stored_query.get("query", stored_query)
                else:
                    database_id = visualization.database_id
                    query_data = stored_query
                # Add limit to the query
                if isinstance(query_data, dict):
                    query_data = {**query_data, "limit": limit}
                query_result = await self.metabase.execute_mbql_query(database_id, query_data, timeout=120.0)
            elif visualization.query_type == "native" and visualization.native_query and visualization.database_id:
                # For native queries, wrap with LIMIT
                sql = visualization.native_query
                if "LIMIT" not in sql.upper():
                    sql = f"SELECT * FROM ({sql}) AS subquery LIMIT {limit}"
                query_result = await self.metabase.execute_native_query(
                    visualization.database_id,
                    sql,
                    timeout=120.0
                )

            if not query_result or "data" not in query_result:
                print(f"[_fetch_all_visualization_data] No data returned from visualization {visualization_id}")
                return []

            # Parse result
            data = query_result["data"]
            cols = data.get("cols", [])
            rows = data.get("rows", [])
            column_names = [col.get("name", f"col_{i}") for i, col in enumerate(cols)]

            print(f"[_fetch_all_visualization_data] Got {len(rows)} rows, columns: {column_names}")

            # Convert all rows to dicts
            results = [dict(zip(column_names, row)) for row in rows]
            return results[:limit]

        except Exception as e:
            print(f"[_fetch_all_visualization_data] Error: {e}")
            import traceback
            print(traceback.format_exc())
            return []

    async def _fetch_visualization_data(
        self,
        visualization_id: int,
        id_column: str,
        record_ids: List[str]
    ) -> List[Dict[str, Any]]:
        """Fetch data from a visualization, filtered by record IDs.

        This executes the visualization query and filters results by the ID column.
        """
        try:
            # Get visualization from database
            query = select(Visualization).where(Visualization.id == visualization_id)
            result = await self.db.execute(query)
            visualization = result.scalar_one_or_none()

            if not visualization:
                print(f"Visualization {visualization_id} not found")
                return []

            # Execute the visualization query
            query_result = None

            if visualization.metabase_question_id:
                query_result = await self.metabase.execute_question(visualization.metabase_question_id)
            elif visualization.query_type == "mbql" and visualization.mbql_query and visualization.database_id:
                stored_query = visualization.mbql_query
                if isinstance(stored_query, dict):
                    database_id = stored_query.get("database", visualization.database_id)
                    query_data = stored_query.get("query", stored_query)
                else:
                    database_id = visualization.database_id
                    query_data = stored_query
                query_result = await self.metabase.execute_mbql_query(database_id, query_data, timeout=120.0)
            elif visualization.query_type == "native" and visualization.native_query and visualization.database_id:
                query_result = await self.metabase.execute_native_query(
                    visualization.database_id,
                    visualization.native_query,
                    timeout=120.0
                )

            if not query_result or "data" not in query_result:
                print(f"No data returned from visualization {visualization_id}")
                return []

            # Parse result
            data = query_result["data"]
            cols = data.get("cols", [])
            rows = data.get("rows", [])
            column_names = [col.get("name", f"col_{i}") for i, col in enumerate(cols)]

            # Find id_column index - try exact match first, then case-insensitive
            id_col_index = None
            for i, name in enumerate(column_names):
                if name == id_column:
                    id_col_index = i
                    break

            # If no exact match, try case-insensitive
            if id_col_index is None:
                for i, name in enumerate(column_names):
                    if name.lower() == id_column.lower():
                        id_col_index = i
                        break

            if id_col_index is None:
                print(f"ID column '{id_column}' not found in visualization results. Available: {column_names}")
                return []

            # Filter rows by record IDs and convert to dicts
            # Compare as strings, handling both numeric and string IDs
            record_ids_set = set(str(rid).strip() for rid in record_ids)
            results = []

            for row in rows:
                row_id_raw = row[id_col_index]
                row_id = str(row_id_raw).strip() if row_id_raw is not None else ''

                # Try exact match first
                if row_id in record_ids_set:
                    results.append(dict(zip(column_names, row)))
                # Also try lowercase match for case-insensitive comparison
                elif row_id.lower() in set(rid.lower() for rid in record_ids_set):
                    results.append(dict(zip(column_names, row)))

            return results

        except Exception as e:
            print(f"Error fetching visualization data: {e}")
            import traceback
            print(traceback.format_exc())
            return []

    # ==================== Available Records ====================

    async def get_available_records(
        self,
        template_id: int,
        id_column: str,
        search: str = "",
        filter_column: str = None,
        filter_operator: str = None,
        filter_value: str = None
    ) -> List[Dict[str, Any]]:
        """Get available records from template's data source for selection dropdown."""
        from app.services.metabase import MetabaseService

        template = await self.get_template(template_id)
        if not template:
            print(f"[get_available_records] Template {template_id} not found")
            return []

        metabase = MetabaseService()

        print(f"[get_available_records] Template: {template.name}, data_source_type: {template.data_source_type}")
        print(f"[get_available_records] database_id: {template.database_id}, table_id: {template.table_id}, visualization_id: {template.visualization_id}")
        print(f"[get_available_records] id_column: {id_column}, search: '{search}'")
        if filter_column and filter_operator and filter_value:
            print(f"[get_available_records] Filter: {filter_column} {filter_operator} '{filter_value}'")

        # Helper function to apply SQL-style filter
        def apply_filter(records: List[Dict], col: str, op: str, val: str) -> List[Dict]:
            if not col or not op or val is None:
                return records

            filtered = []
            for row in records:
                row_val = row.get(col)
                if row_val is None:
                    continue

                try:
                    # Try numeric comparison if both values are numbers
                    if op in ['>', '<', '>=', '<=']:
                        try:
                            row_num = float(row_val)
                            val_num = float(val)
                            if op == '>' and row_num > val_num:
                                filtered.append(row)
                            elif op == '<' and row_num < val_num:
                                filtered.append(row)
                            elif op == '>=' and row_num >= val_num:
                                filtered.append(row)
                            elif op == '<=' and row_num <= val_num:
                                filtered.append(row)
                        except (ValueError, TypeError):
                            # Fall back to string comparison
                            if op == '>' and str(row_val) > val:
                                filtered.append(row)
                            elif op == '<' and str(row_val) < val:
                                filtered.append(row)
                            elif op == '>=' and str(row_val) >= val:
                                filtered.append(row)
                            elif op == '<=' and str(row_val) <= val:
                                filtered.append(row)
                    elif op == '=':
                        if str(row_val).lower() == val.lower():
                            filtered.append(row)
                    elif op == '!=':
                        if str(row_val).lower() != val.lower():
                            filtered.append(row)
                    elif op == 'contains':
                        if val.lower() in str(row_val).lower():
                            filtered.append(row)
                except Exception as e:
                    print(f"[apply_filter] Error comparing values: {e}")
                    continue

            return filtered

        # Check data source type
        if template.data_source_type == "visualization" and template.visualization_id:
            # Fetch ALL data from visualization (no limit)
            print(f"[get_available_records] Fetching from visualization {template.visualization_id}")
            data = await self._fetch_all_visualization_data(template.visualization_id, limit=10000)
            print(f"[get_available_records] Visualization returned {len(data) if data else 0} records")
            if not data:
                return []

            # Apply column filter if provided
            if filter_column and filter_operator and filter_value:
                data = apply_filter(data, filter_column, filter_operator, filter_value)
                print(f"[get_available_records] After column filter: {len(data)} records")

            # Filter by search if provided
            if search:
                search_lower = search.lower()
                data = [
                    row for row in data
                    if any(
                        search_lower in str(v).lower()
                        for v in row.values()
                    )
                ]
                print(f"[get_available_records] After search filter: {len(data)} records")

            print(f"[get_available_records] Returning {len(data)} records")
            return data

        elif template.database_id and template.table_id:
            # Fetch ALL data from database table (no limit)
            print(f"[get_available_records] Fetching from database table {template.table_id}")
            try:
                # Build query to fetch all records
                query_data = {
                    "database": template.database_id,
                    "type": "query",
                    "query": {
                        "source-table": template.table_id,
                        "limit": 10000  # High limit to get all records
                    }
                }

                result = await metabase.execute_query(query_data)
                rows = result.get("data", {}).get("rows", [])
                cols = result.get("data", {}).get("cols", [])
                print(f"[get_available_records] Database query returned {len(rows)} rows, {len(cols)} cols")

                if not rows or not cols:
                    return []

                # Convert to list of dicts
                col_names = [c.get("name", f"col_{i}") for i, c in enumerate(cols)]
                records = []
                for row in rows:
                    record = {col_names[i]: row[i] for i in range(len(col_names))}
                    records.append(record)

                # Apply column filter if provided
                if filter_column and filter_operator and filter_value:
                    records = apply_filter(records, filter_column, filter_operator, filter_value)
                    print(f"[get_available_records] After column filter: {len(records)} records")

                # Filter by search if provided
                if search:
                    search_lower = search.lower()
                    records = [
                        row for row in records
                        if any(
                            search_lower in str(v).lower()
                            for v in row.values()
                        )
                    ]
                    print(f"[get_available_records] After search filter: {len(records)} records")

                print(f"[get_available_records] Returning {len(records)} records")
                return records

            except Exception as e:
                print(f"[get_available_records] Error fetching records from database: {e}")
                import traceback
                print(traceback.format_exc())
                return []

        print(f"[get_available_records] No valid data source found - returning empty list")
        return []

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

    async def preview_letter_pdf(self, data: LetterPdfPreviewRequest) -> LetterPdfPreviewResponse:
        """Generate a PDF preview of the letter for a specific employee."""
        query = select(LetterTemplate).where(LetterTemplate.id == data.template_id)
        result = await self.db.execute(query)
        template = result.scalar_one_or_none()

        if not template:
            return LetterPdfPreviewResponse(
                success=False,
                error="Template not found"
            )

        # Check data source type
        data_source_type = getattr(template, 'data_source_type', None) or 'table'
        viz_id = getattr(template, 'visualization_id', None)
        has_table_source = template.database_id and template.table_id
        has_viz_source = data_source_type == 'visualization' and viz_id

        if not has_table_source and not has_viz_source:
            return LetterPdfPreviewResponse(
                success=False,
                error="No data source configured for this template"
            )

        # Fetch employee data
        employee_data = None
        if data_source_type == 'visualization' and viz_id:
            results = await self._fetch_visualization_data(
                viz_id,
                data.id_column,
                [data.employee_id]
            )
            employee_data = results[0] if results else None
        else:
            employee_data = await self._fetch_employee_data(
                template.database_id,
                template.table_id,
                data.id_column,
                data.employee_id
            )

        if not employee_data:
            return LetterPdfPreviewResponse(
                success=False,
                error=f"Record with ID '{data.employee_id}' not found"
            )

        # Prepare manual values
        manual_values = {}
        if data.global_values:
            for v in data.global_values:
                manual_values[v.placeholder_name] = v.value
        if data.per_employee_values:
            for v in data.per_employee_values:
                manual_values[v.placeholder_name] = v.value

        # Generate the PDF using WeasyPrint for exact HTML rendering
        try:
            pdf_bytes = self._generate_pdf_weasyprint(
                template.content,
                template.placeholders or [],
                template.style or {},
                template.page_settings or {},
                employee_data,
                manual_values,
                template.header_footer or {},
            )

            # Convert PDF to base64
            pdf_base64 = base64.b64encode(pdf_bytes).decode('utf-8')

            # Convert PDF to PNG image for clean preview (no viewer chrome)
            image_base64 = None
            if PDF2IMAGE_AVAILABLE:
                try:
                    images = convert_from_bytes(pdf_bytes, dpi=150, first_page=1, last_page=1)
                    if images:
                        img_buffer = BytesIO()
                        images[0].save(img_buffer, format='PNG')
                        img_buffer.seek(0)
                        image_base64 = base64.b64encode(img_buffer.getvalue()).decode('utf-8')
                except Exception as img_err:
                    print(f"Error converting PDF to image: {img_err}")
                    # Fall back to PDF preview

            return LetterPdfPreviewResponse(
                success=True,
                pdf_base64=pdf_base64,
                image_base64=image_base64,
                filename=f"preview_{data.employee_id}.pdf",
                employee_data=employee_data
            )
        except Exception as e:
            import traceback
            print(f"Error generating PDF preview: {e}")
            print(traceback.format_exc())
            return LetterPdfPreviewResponse(
                success=False,
                error=str(e)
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

        # Check if data source is configured
        data_source_type = getattr(template, 'data_source_type', None) or 'table'
        viz_id = getattr(template, 'visualization_id', None)
        has_table_source = template.database_id and template.table_id
        has_viz_source = data_source_type == 'visualization' and viz_id

        if not has_table_source and not has_viz_source:
            return LetterGenerateResponse(
                success=False,
                message="No data source configured for this template. Please select a table or visualization in the Letter Builder.",
            )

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

            # Fetch data based on data source type
            if data_source_type == 'visualization' and viz_id:
                # Use visualization data source
                results = await self._fetch_visualization_data(
                    viz_id,
                    data.id_column,
                    [data.employee_id]
                )
                employee_data = results[0] if results else None
            else:
                # Use table data source (original behavior)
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

            # Generate PDF using WeasyPrint for exact HTML rendering
            pdf_bytes = self._generate_pdf_weasyprint(
                template.content,
                template.placeholders or [],
                template.style or {},
                template.page_settings or {},
                employee_data,
                manual_values,
                template.header_footer or {},
            )

            # Store generated file to disk
            job_id = str(uuid.uuid4())
            filename = f"letter_{data.employee_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
            _store_generated_file(job_id, pdf_bytes, filename, "application/pdf")

            # Save to database if requested
            if data.save_to_db:
                from app.services.generated_letter_service import GeneratedLetterService
                gen_service = GeneratedLetterService(self.db)
                # Get employee name from data
                emp_name = employee_data.get('emp_name') or employee_data.get('name') or employee_data.get('employee_name') or str(data.employee_id)
                await gen_service.create_letter(
                    template_id=template.id,
                    template_name=template.name,
                    employee_id=str(data.employee_id),
                    employee_name=emp_name,
                    field_values={**employee_data, **manual_values},
                    pdf_data=pdf_bytes,
                    pdf_filename=filename,
                    status=data.status or "not_issued",
                )

            return LetterGenerateResponse(
                success=True,
                message="Letter generated successfully" + (" and saved" if data.save_to_db else ""),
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
            letters_to_save = []  # For database saving

            # For visualization, fetch all data at once (more efficient)
            if data_source_type == 'visualization' and viz_id:
                all_employee_data = await self._fetch_visualization_data(
                    viz_id,
                    data.id_column,
                    data.employee_ids
                )
                # Create a map for quick lookup
                employee_data_map = {
                    str(d.get(data.id_column, '')).lower(): d
                    for d in all_employee_data
                }
            else:
                employee_data_map = None

            with zipfile.ZipFile(zip_buffer, 'w', zipfile.ZIP_DEFLATED) as zip_file:
                for emp_id in data.employee_ids:
                    # Fetch data based on source type
                    if employee_data_map is not None:
                        employee_data = employee_data_map.get(str(emp_id).lower())
                    else:
                        employee_data = await self._fetch_employee_data(
                            template.database_id,
                            template.table_id,
                            data.id_column,
                            emp_id
                        )

                    if employee_data:
                        # Merge manual values
                        manual_values = {**global_values, **per_emp_values.get(emp_id, {})}

                        # Generate PDF using WeasyPrint for exact HTML rendering
                        pdf_bytes = self._generate_pdf_weasyprint(
                            template.content,
                            template.placeholders or [],
                            template.style or {},
                            template.page_settings or {},
                            employee_data,
                            manual_values,
                            template.header_footer or {},
                        )

                        # Add to ZIP
                        filename = f"letter_{emp_id}.pdf"
                        zip_file.writestr(filename, pdf_bytes)
                        letter_count += 1

                        # Collect for database saving
                        if data.save_to_db:
                            emp_name = employee_data.get('emp_name') or employee_data.get('name') or employee_data.get('employee_name') or str(emp_id)
                            letters_to_save.append({
                                "template_id": template.id,
                                "template_name": template.name,
                                "employee_id": str(emp_id),
                                "employee_name": emp_name,
                                "field_values": {**employee_data, **manual_values},
                                "pdf_data": pdf_bytes,
                                "pdf_filename": filename,
                            })

            zip_buffer.seek(0)
            zip_bytes = zip_buffer.getvalue()

            # Store generated file to disk
            job_id = str(uuid.uuid4())
            filename = f"letters_bulk_{datetime.now().strftime('%Y%m%d_%H%M%S')}.zip"
            _store_generated_file(job_id, zip_bytes, filename, "application/zip")

            # Save to database if requested
            if data.save_to_db and letters_to_save:
                from app.services.generated_letter_service import GeneratedLetterService
                gen_service = GeneratedLetterService(self.db)
                await gen_service.create_letters_batch(letters_to_save, status=data.status or "not_issued")

            return LetterGenerateResponse(
                success=True,
                message=f"Generated {letter_count} letters successfully" + (" and saved" if data.save_to_db else ""),
                job_id=job_id,
                download_url=f"/api/v1/letters/generate/{job_id}/download",
                letter_count=letter_count,
            )

    async def get_generated_file(self, job_id: str) -> Optional[Tuple[bytes, str, str]]:
        """Get a generated file by job ID."""
        # Use file-based storage (survives server restarts)
        result = _retrieve_generated_file(job_id)
        if result:
            return result

        # Fallback to in-memory storage for backward compatibility
        if job_id in _generated_files:
            file_data, filename, content_type, created_at = _generated_files[job_id]
            return file_data, filename, content_type

        return None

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

    def _convert_font_tags_to_spans(self, content: str) -> str:
        """Convert legacy <font> tags to <span> with inline styles.

        The browser's document.execCommand generates <font> tags for font changes,
        but WeasyPrint handles <span style="..."> better.

        Converts:
        - <font face="Arial">text</font> -> <span style="font-family: Arial;">text</span>
        - <font color="#ff0000">text</font> -> <span style="color: #ff0000;">text</span>
        - <font size="4">text</font> -> <span style="font-size: 18px;">text</span>
        """
        import re

        # Font size mapping (browser's execCommand uses 1-7 scale)
        size_map = {
            '1': '10px', '2': '13px', '3': '16px', '4': '18px',
            '5': '24px', '6': '32px', '7': '48px'
        }

        def convert_font_tag(match):
            tag_content = match.group(1)  # The attributes part
            inner_text = match.group(2)   # The content inside <font>...</font>

            styles = []

            # Extract face attribute
            face_match = re.search(r'face\s*=\s*["\']?([^"\'>\s]+)["\']?', tag_content, re.IGNORECASE)
            if face_match:
                styles.append(f"font-family: {face_match.group(1)}")

            # Extract color attribute
            color_match = re.search(r'color\s*=\s*["\']?([^"\'>\s]+)["\']?', tag_content, re.IGNORECASE)
            if color_match:
                styles.append(f"color: {color_match.group(1)}")

            # Extract size attribute
            size_match = re.search(r'size\s*=\s*["\']?([^"\'>\s]+)["\']?', tag_content, re.IGNORECASE)
            if size_match:
                size_val = size_match.group(1)
                if size_val in size_map:
                    styles.append(f"font-size: {size_map[size_val]}")

            if styles:
                return f'<span style="{"; ".join(styles)};">{inner_text}</span>'
            else:
                return inner_text

        # Match <font ...>...</font> tags (handle nested tags carefully)
        # Use non-greedy matching for the inner content
        font_pattern = re.compile(r'<font\s+([^>]*)>(.*?)</font>', re.IGNORECASE | re.DOTALL)

        # Keep converting until no more font tags (handles nested cases)
        prev_content = None
        while prev_content != content:
            prev_content = content
            content = font_pattern.sub(convert_font_tag, content)

        return content

    def _fix_font_family_syntax(self, content: str) -> str:
        """Fix invalid font-family syntax and add proper fallbacks.

        Fixes issues like:
        - 'Georgia,;' -> 'Georgia, serif'
        - 'Arial,;' -> 'Arial, sans-serif'
        - Adds proper fallbacks for common fonts
        """
        import re

        # Font fallback mapping
        font_fallbacks = {
            'Georgia': 'Georgia, "Liberation Serif", serif',
            'Times New Roman': '"Times New Roman", "Liberation Serif", serif',
            'Times': 'Times, "Liberation Serif", serif',
            'Arial': 'Arial, "Liberation Sans", sans-serif',
            'Helvetica': 'Helvetica, "Liberation Sans", sans-serif',
            'Verdana': 'Verdana, "DejaVu Sans", sans-serif',
            'Courier New': '"Courier New", "Liberation Mono", monospace',
            'Courier': 'Courier, "Liberation Mono", monospace',
        }

        def fix_font_family(match):
            style_attr = match.group(1)  # Full style attribute content

            # Find font-family declarations
            font_pattern = re.compile(
                r'font-family:\s*([^;}"]+?)\s*[;"}]',
                re.IGNORECASE
            )

            def replace_font(font_match):
                font_value = font_match.group(1).strip()

                # Fix invalid syntax like "Georgia,;" or "Arial,;"
                font_value = re.sub(r',\s*;?\s*$', '', font_value)
                font_value = re.sub(r',\s*,', ',', font_value)

                # Check if it's a known font without fallback
                for font_name, fallback in font_fallbacks.items():
                    if re.match(rf'^["\']?{re.escape(font_name)}["\']?$', font_value, re.IGNORECASE):
                        return f'font-family: {fallback};'

                # If already has fallback, just clean up
                if ',' in font_value:
                    return f'font-family: {font_value};'

                # Single font without fallback - add generic serif/sans-serif
                # Default to serif for unknown fonts
                return f'font-family: {font_value}, serif;'

            # Replace all font-family declarations in this style attribute
            fixed_style = font_pattern.sub(replace_font, style_attr)
            return f'style="{fixed_style}"'

        # Match all style attributes
        style_pattern = re.compile(r'style="([^"]*)"', re.IGNORECASE)
        content = style_pattern.sub(fix_font_family, content)

        return content

    def _process_page_numbers(self, content: str) -> str:
        """Process page number placeholders for PDF generation.

        Replaces page number placeholder spans with proper content for WeasyPrint.
        """
        import re

        # Pattern to match simple page number placeholder
        # <span class="page-number-placeholder" data-page-format="simple" ...>...</span>
        simple_pattern = re.compile(
            r'<span[^>]*class="page-number-placeholder"[^>]*data-page-format="simple"[^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        content = simple_pattern.sub(
            '<span class="page-number-simple"></span>',
            content
        )

        # Pattern to match "page of total" placeholder
        of_total_pattern = re.compile(
            r'<span[^>]*class="page-number-placeholder"[^>]*data-page-format="of_total"[^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        content = of_total_pattern.sub(
            '<span class="page-number-of-total"></span>',
            content
        )

        # Also handle reverse attribute order
        simple_pattern2 = re.compile(
            r'<span[^>]*data-page-format="simple"[^>]*class="page-number-placeholder"[^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        content = simple_pattern2.sub(
            '<span class="page-number-simple"></span>',
            content
        )

        of_total_pattern2 = re.compile(
            r'<span[^>]*data-page-format="of_total"[^>]*class="page-number-placeholder"[^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        content = of_total_pattern2.sub(
            '<span class="page-number-of-total"></span>',
            content
        )

        return content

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

        # First, extract placeholders from HTML content if placeholders list is empty
        # This handles the case where placeholders are in the HTML but not saved in the template
        if not placeholders:
            # Find all data-placeholder attributes in the HTML
            html_placeholder_pattern = re.compile(r'data-placeholder\s*=\s*["\']([^"\']+)["\']', re.IGNORECASE)
            found_names = html_placeholder_pattern.findall(content)
            placeholders = [{'name': name, 'type': 'database', 'column': name} for name in set(found_names)]

        for placeholder in placeholders:
            name = placeholder.get('name', '')
            p_type = placeholder.get('type', 'database')
            column = placeholder.get('column', name)

            # Check for override value first (from grid editor or manual input)
            # This allows users to override any field value, including database fields
            if name in manual_values and manual_values[name]:
                value = manual_values[name]
            elif p_type == 'database':
                # Fall back to database value
                # Try column name first, then placeholder name
                value = employee_data.get(column)
                if value is None:
                    value = employee_data.get(name)
                if value is None:
                    value = ''
                value = str(value)
            else:
                # Manual placeholder with no value
                value = ''

            # Pattern 1: @{name} format
            pattern1 = f"@{{{name}}}"
            if pattern1 in result:
                result = result.replace(pattern1, value)

            # Pattern 2: HTML span with data-placeholder attribute
            # Match: <span ... data-placeholder="name" ...>[any text]</span>
            # Use a more flexible regex that handles various attribute orders and styles
            html_pattern = re.compile(
                rf'<span[^>]*\bdata-placeholder\s*=\s*["\']?{re.escape(name)}["\']?[^>]*>.*?</span>',
                re.IGNORECASE | re.DOTALL
            )
            if html_pattern.search(result):
                result = html_pattern.sub(value, result)

            # Pattern 3: [Display Name] format (convert name to display format)
            display_name = name.replace('_', ' ').title()
            pattern3 = f"[{display_name}]"
            if pattern3 in result:
                result = result.replace(pattern3, value)

        return result

    def _generate_pdf_weasyprint(
        self,
        content: str,
        placeholders: List[Dict[str, Any]],
        style: Dict[str, Any],
        page_settings: Dict[str, Any],
        employee_data: Dict[str, Any],
        manual_values: Dict[str, str],
        header_footer: Dict[str, Any] = None,
    ) -> bytes:
        """Generate a PDF letter using WeasyPrint for exact HTML rendering.

        This method renders HTML/CSS exactly as it appears in the browser editor,
        ensuring WYSIWYG output.
        """
        if not WEASYPRINT_AVAILABLE:
            # Fallback to ReportLab if WeasyPrint is not installed
            return self._generate_pdf(
                content, placeholders, style, page_settings,
                employee_data, manual_values, header_footer
            )

        # Replace placeholders
        final_content = self._replace_placeholders(
            content, placeholders, employee_data, manual_values
        )

        # Convert legacy <font> tags to modern <span> with inline styles
        # This ensures WeasyPrint properly renders font attributes
        final_content = self._convert_font_tags_to_spans(final_content)

        # Clean up invalid font-family syntax and add proper fallbacks
        final_content = self._fix_font_family_syntax(final_content)

        # Process page number placeholders - clear their text content so CSS ::after works
        final_content = self._process_page_numbers(final_content)

        # Debug: Print the content being rendered
        print(f"[PDF DEBUG] ========== START PDF GENERATION ==========")
        print(f"[PDF DEBUG] Content (full): {final_content}")
        print(f"[PDF DEBUG] Style: {style}")
        print(f"[PDF DEBUG] Page settings: {page_settings}")
        print(f"[PDF DEBUG] Header/Footer: {header_footer}")

        # Get page size dimensions in mm
        page_size_mm = {
            'A4': {'width': 210, 'height': 297},
            'Letter': {'width': 216, 'height': 279},
            'Legal': {'width': 216, 'height': 356},
        }
        size_config = page_size_mm.get(page_settings.get('size', 'A4'), page_size_mm['A4'])

        # Handle orientation
        if page_settings.get('orientation') == 'landscape':
            page_width = size_config['height']
            page_height = size_config['width']
        else:
            page_width = size_config['width']
            page_height = size_config['height']

        # Get margins (in pixels, convert to mm: 1px ≈ 0.264583mm at 96dpi)
        margins = page_settings.get('margins', {})
        px_to_mm = 0.264583
        top_margin_mm = margins.get('top', 72) * px_to_mm
        right_margin_mm = margins.get('right', 72) * px_to_mm
        bottom_margin_mm = margins.get('bottom', 72) * px_to_mm
        left_margin_mm = margins.get('left', 72) * px_to_mm

        # Add content top offset if letterhead is enabled
        content_top_offset_mm = 0
        if header_footer and header_footer.get('enabled'):
            content_top_offset = header_footer.get('contentTopOffset', 0)
            content_top_offset_mm = content_top_offset * px_to_mm

        # Debug: Print calculated margins
        print(f"[PDF DEBUG] Calculated margins (mm): top={top_margin_mm + content_top_offset_mm}, right={right_margin_mm}, bottom={bottom_margin_mm}, left={left_margin_mm}")
        print(f"[PDF DEBUG] Content top offset (mm): {content_top_offset_mm}")

        # Get style settings
        font_size = style.get('fontSize', 14)
        font_family = style.get('fontFamily', 'Arial, sans-serif')
        line_height = style.get('lineHeight', 1.75)
        text_color = style.get('color', '#000000')

        # Prepare background image CSS if letterhead is enabled
        background_css = ""
        bg_opacity = 1.0
        if header_footer and header_footer.get('enabled') and header_footer.get('backgroundImage'):
            bg_image = header_footer.get('backgroundImage', '')
            bg_opacity = header_footer.get('opacity', 100) / 100
            if bg_image:
                background_css = f"background-image: url('{bg_image}');"

        # Build HTML document
        # Strategy: Use @page with NO margins so background covers full page
        # Then use padding on the content wrapper to create margins + content offset
        # This matches how the editor works (background absolute, content has padding)
        html_content = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <style>
        /* Font substitution for common fonts not available in container */
        /* Map Georgia to Liberation Serif (similar serif font) */
        @font-face {{
            font-family: 'Georgia';
            src: local('Liberation Serif'), local('DejaVu Serif');
        }}

        @page {{
            size: {page_width}mm {page_height}mm;
            margin: 0;
        }}

        /* Page number placeholders */
        .page-number-simple::after {{
            content: counter(page);
        }}
        .page-number-of-total::after {{
            content: counter(page) " of " counter(pages);
        }}
        .page-number-simple,
        .page-number-of-total {{
            font-size: inherit;
            color: inherit;
        }}

        html, body {{
            margin: 0;
            padding: 0;
            font-family: {font_family};
            font-size: {font_size}px;
            line-height: {line_height};
            color: {text_color};
            width: {page_width}mm;
            min-height: {page_height}mm;
        }}

        body {{
            position: relative;
        }}

        /* Background layer for letterhead - covers entire page */
        .background-layer {{
            position: fixed;
            top: 0;
            left: 0;
            width: {page_width}mm;
            height: {page_height}mm;
            z-index: -1;
            {background_css}
            background-size: cover;
            background-position: center top;
            background-repeat: no-repeat;
            opacity: {bg_opacity};
        }}

        /* Content layer with padding for margins */
        .content {{
            position: relative;
            z-index: 1;
            box-sizing: border-box;
            padding-top: {top_margin_mm + content_top_offset_mm}mm;
            padding-right: {right_margin_mm}mm;
            padding-bottom: {bottom_margin_mm}mm;
            padding-left: {left_margin_mm}mm;
            min-height: {page_height}mm;
        }}

        /* ========================================
           EDITOR FORMATTING SUPPORT
           Support all HTML elements generated by
           document.execCommand in the editor
           ======================================== */

        /* Bold text */
        b, strong {{
            font-weight: bold;
        }}

        /* Italic text */
        i, em {{
            font-style: italic;
        }}

        /* Underline text */
        u {{
            text-decoration: underline;
        }}

        /* Strikethrough text */
        s, strike, del {{
            text-decoration: line-through;
        }}

        /* Legacy font tags are converted to spans in Python preprocessing */
        /* This is a fallback in case any remain */
        font[size="1"] {{ font-size: 10px; }}
        font[size="2"] {{ font-size: 13px; }}
        font[size="3"] {{ font-size: 16px; }}
        font[size="4"] {{ font-size: 18px; }}
        font[size="5"] {{ font-size: 24px; }}
        font[size="6"] {{ font-size: 32px; }}
        font[size="7"] {{ font-size: 48px; }}

        /* Preserve ALL inline styles from spans */
        span {{
            /* Inline styles are applied directly */
        }}

        /* Text alignment (from execCommand justify*) */
        div[align="left"], p[align="left"] {{
            text-align: left;
        }}
        div[align="center"], p[align="center"] {{
            text-align: center;
        }}
        div[align="right"], p[align="right"] {{
            text-align: right;
        }}
        div[align="justify"], p[align="justify"] {{
            text-align: justify;
        }}

        /* Lists */
        ul, ol {{
            margin: 0.5em 0;
            padding-left: 2em;
        }}
        li {{
            margin: 0.25em 0;
        }}

        /* Typography defaults */
        p {{
            margin: 0 0 0.5em 0;
        }}

        div {{
            margin: 0;
        }}

        /* Ensure line breaks work */
        br {{
            display: block;
            content: "";
        }}

        /* Page breaks */
        .page-break {{
            page-break-after: always;
            break-after: page;
            border: none;
            margin: 0;
            padding: 0;
            height: 0;
        }}
        .page-break span {{
            display: none;
        }}

        /* Tables */
        table {{
            border-collapse: collapse;
            width: 100%;
            margin: 10px 0;
        }}
        td, th {{
            border: 1px solid #ccc;
            padding: 8px;
            min-width: 50px;
        }}
        th {{
            background-color: #f5f5f5;
            font-weight: bold;
        }}

        /* Images */
        img {{
            max-width: 100%;
            height: auto;
        }}
        img[data-resizable] {{
            display: inline-block;
        }}
    </style>
</head>
<body>
    <div class="background-layer"></div>
    <div class="content">
        {final_content}
    </div>
</body>
</html>
"""

        # Debug: Save HTML for inspection
        print(f"[PDF DEBUG] Generated HTML (first 2000 chars): {html_content[:2000]}")
        print(f"[PDF DEBUG] ========== END PDF DEBUG ==========")

        # Generate PDF using WeasyPrint
        try:
            pdf_bytes = HTML(string=html_content).write_pdf()
            return pdf_bytes
        except Exception as e:
            print(f"WeasyPrint error: {e}")
            import traceback
            traceback.print_exc()
            # Fallback to ReportLab
            return self._generate_pdf(
                content, placeholders, style, page_settings,
                employee_data, manual_values, header_footer
            )

    def _generate_pdf(
        self,
        content: str,
        placeholders: List[Dict[str, Any]],
        style: Dict[str, Any],
        page_settings: Dict[str, Any],
        employee_data: Dict[str, Any],
        manual_values: Dict[str, str],
        header_footer: Dict[str, Any] = None,
    ) -> bytes:
        """Generate a PDF letter with proper styling and optional letterhead background."""
        # Replace placeholders
        final_content = self._replace_placeholders(
            content, placeholders, employee_data, manual_values
        )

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

        # Get margins (convert pixels to points: 1px ≈ 0.75pt at 96dpi)
        margins = page_settings.get('margins', {})
        px_to_pt = 0.75
        top_margin = margins.get('top', 72) * px_to_pt
        right_margin = margins.get('right', 72) * px_to_pt
        bottom_margin = margins.get('bottom', 72) * px_to_pt
        left_margin = margins.get('left', 72) * px_to_pt

        # Add content top offset if letterhead is enabled (to push content below letterhead header)
        if header_footer and header_footer.get('enabled'):
            content_top_offset = header_footer.get('contentTopOffset', 0) * px_to_pt
            top_margin += content_top_offset

        # Create PDF buffer
        buffer = BytesIO()

        # Prepare letterhead background if enabled
        background_image = None
        if header_footer and header_footer.get('enabled') and header_footer.get('backgroundImage'):
            bg_data = header_footer.get('backgroundImage', '')
            if bg_data.startswith('data:image'):
                # Extract base64 data
                try:
                    _, base64_data = bg_data.split(',', 1)
                    background_image = BytesIO(base64.b64decode(base64_data))
                except Exception as e:
                    print(f"Error processing background image: {e}")

        # Custom canvas with background support
        def add_background(canvas, doc):
            if background_image:
                background_image.seek(0)
                canvas.saveState()
                # Draw background image covering the entire page
                try:
                    from reportlab.lib.utils import ImageReader
                    img = ImageReader(background_image)
                    canvas.drawImage(
                        img,
                        0, 0,
                        width=page_size[0],
                        height=page_size[1],
                        preserveAspectRatio=False,
                        mask='auto'
                    )
                except Exception as e:
                    print(f"Error drawing background: {e}")
                    import traceback
                    traceback.print_exc()
                canvas.restoreState()

        # Create document
        doc = SimpleDocTemplate(
            buffer,
            pagesize=page_size,
            topMargin=top_margin,
            rightMargin=right_margin,
            bottomMargin=bottom_margin,
            leftMargin=left_margin,
        )

        # Default font size from style or 14
        default_font_size = style.get('fontSize', 14)

        # Map text alignment
        alignment_map = {
            'left': TA_LEFT,
            'center': TA_CENTER,
            'right': TA_RIGHT,
            'justify': TA_JUSTIFY,
        }

        # Create base paragraph style
        base_style = ParagraphStyle(
            'LetterStyle',
            fontSize=default_font_size,
            leading=default_font_size * 1.75,  # Match editor line-height of 1.75
            alignment=alignment_map.get(style.get('textAlign', 'left'), TA_LEFT),
            textColor=black,
            fontName='Helvetica',
            spaceAfter=default_font_size * 0.5,
        )

        # Build story (content)
        story = []

        # Convert HTML content to ReportLab-compatible format with styling preserved
        processed_content = self._html_to_reportlab_styled(final_content, default_font_size)

        # Split content by double newlines (paragraphs)
        paragraphs = re.split(r'\n\n+', processed_content)
        for para in paragraphs:
            para = para.strip()
            if para:
                # Check for alignment in the paragraph
                para_style = ParagraphStyle('ParaStyle', parent=base_style)

                # Handle single newlines as line breaks within paragraph
                para = para.replace('\n', '<br/>')

                try:
                    story.append(Paragraph(para, para_style))
                except Exception as e:
                    print(f"Warning: Paragraph parsing failed: {e}")
                    # Escape problematic content
                    safe_para = self._escape_for_reportlab(para)
                    try:
                        story.append(Paragraph(safe_para, para_style))
                    except:
                        # Last resort: plain text
                        story.append(Paragraph(para.replace('<', '&lt;').replace('>', '&gt;'), para_style))

        # Build PDF with background callback if background image exists
        try:
            if background_image:
                doc.build(story, onFirstPage=add_background, onLaterPages=add_background)
            else:
                doc.build(story)
        except Exception as e:
            print(f"Error building PDF: {e}")
            import traceback
            print(traceback.format_exc())
            raise

        buffer.seek(0)
        return buffer.getvalue()

    def _escape_for_reportlab(self, text: str) -> str:
        """Escape special characters for ReportLab while preserving allowed tags."""
        import re
        # Temporarily replace allowed tags
        allowed_tags = ['b', 'i', 'u', 'strike', 'br', 'font', 'super', 'sub']
        tag_placeholders = {}
        counter = 0

        for tag in allowed_tags:
            # Opening tags with attributes
            pattern = f'<{tag}[^>]*>'
            for match in re.finditer(pattern, text, re.IGNORECASE):
                placeholder = f'__TAG_PLACEHOLDER_{counter}__'
                tag_placeholders[placeholder] = match.group(0)
                text = text.replace(match.group(0), placeholder, 1)
                counter += 1
            # Closing tags
            pattern = f'</{tag}>'
            for match in re.finditer(pattern, text, re.IGNORECASE):
                placeholder = f'__TAG_PLACEHOLDER_{counter}__'
                tag_placeholders[placeholder] = match.group(0)
                text = text.replace(match.group(0), placeholder, 1)
                counter += 1
            # Self-closing tags
            pattern = f'<{tag}/>'
            for match in re.finditer(pattern, text, re.IGNORECASE):
                placeholder = f'__TAG_PLACEHOLDER_{counter}__'
                tag_placeholders[placeholder] = match.group(0)
                text = text.replace(match.group(0), placeholder, 1)
                counter += 1

        # Escape remaining < and >
        text = text.replace('&', '&amp;')
        text = text.replace('<', '&lt;')
        text = text.replace('>', '&gt;')

        # Restore allowed tags
        for placeholder, tag in tag_placeholders.items():
            text = text.replace(placeholder, tag)

        return text

    def _html_to_reportlab_styled(self, html_content: str, default_font_size: int = 14) -> str:
        """Convert HTML content from the editor to ReportLab-compatible format.

        Preserves inline styles by converting them to ReportLab's <font> tags.
        ReportLab's Paragraph supports:
        - <b>, <i>, <u>, <strike> for formatting
        - <br/> for line breaks
        - <font face="..." size="..." color="..."> for font styling
        """
        import re
        from html import unescape

        result = html_content

        # First, handle any remaining placeholder spans that weren't replaced
        placeholder_span_pattern = re.compile(
            r'<span[^>]*class=["\']?placeholder-tag["\']?[^>]*>\s*\[([^\]]+)\]\s*</span>',
            re.IGNORECASE | re.DOTALL
        )
        result = placeholder_span_pattern.sub(r'[\1]', result)

        # Handle data-placeholder spans that weren't replaced
        data_placeholder_pattern = re.compile(
            r'<span[^>]*data-placeholder=["\'][^"\']+["\'][^>]*>.*?</span>',
            re.IGNORECASE | re.DOTALL
        )
        result = data_placeholder_pattern.sub('[N/A]', result)

        # Unescape HTML entities first
        result = unescape(result)

        # Replace &nbsp; with regular space
        result = result.replace('&nbsp;', ' ')
        result = result.replace('\u00a0', ' ')

        # Convert <br> and <br/> to newlines
        result = re.sub(r'<br\s*/?>', '\n', result, flags=re.IGNORECASE)

        # Process spans with inline styles - convert to ReportLab <font> tags
        def convert_styled_span(match):
            style_attr = match.group(1)
            content = match.group(2)

            font_attrs = []

            # Extract font-size (convert px to points)
            font_size_match = re.search(r'font-size:\s*(\d+)px', style_attr, re.IGNORECASE)
            if font_size_match:
                # Convert px to points (roughly 1px = 0.75pt)
                size_px = int(font_size_match.group(1))
                font_attrs.append(f'size="{size_px}"')

            # Extract color
            color_match = re.search(r'(?:^|;)\s*color:\s*([^;]+)', style_attr, re.IGNORECASE)
            if color_match:
                color = color_match.group(1).strip()
                # Handle rgb() format
                rgb_match = re.match(r'rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)', color)
                if rgb_match:
                    r, g, b = int(rgb_match.group(1)), int(rgb_match.group(2)), int(rgb_match.group(3))
                    color = f'#{r:02x}{g:02x}{b:02x}'
                if color and color != 'inherit':
                    font_attrs.append(f'color="{color}"')

            # Extract font-family
            font_family_match = re.search(r'font-family:\s*([^;]+)', style_attr, re.IGNORECASE)
            if font_family_match:
                font_family = font_family_match.group(1).strip().strip('"\'')
                # Map common fonts to Helvetica (ReportLab's built-in)
                if 'arial' in font_family.lower() or 'sans' in font_family.lower():
                    font_attrs.append('face="Helvetica"')
                elif 'times' in font_family.lower() or 'serif' in font_family.lower():
                    font_attrs.append('face="Times-Roman"')
                elif 'courier' in font_family.lower() or 'mono' in font_family.lower():
                    font_attrs.append('face="Courier"')

            # Check for font-weight: bold
            if re.search(r'font-weight:\s*(bold|[6-9]00)', style_attr, re.IGNORECASE):
                content = f'<b>{content}</b>'

            # Check for font-style: italic
            if re.search(r'font-style:\s*italic', style_attr, re.IGNORECASE):
                content = f'<i>{content}</i>'

            # Check for text-decoration: underline
            if re.search(r'text-decoration[^:]*:\s*underline', style_attr, re.IGNORECASE):
                content = f'<u>{content}</u>'

            # Check for text-decoration: line-through
            if re.search(r'text-decoration[^:]*:\s*line-through', style_attr, re.IGNORECASE):
                content = f'<strike>{content}</strike>'

            if font_attrs:
                return f'<font {" ".join(font_attrs)}>{content}</font>'
            return content

        # Match span tags with style attributes
        span_pattern = re.compile(
            r'<span[^>]*style=["\']([^"\']+)["\'][^>]*>(.*?)</span>',
            re.IGNORECASE | re.DOTALL
        )
        result = span_pattern.sub(convert_styled_span, result)

        # Convert <div> blocks to paragraphs
        result = re.sub(r'<div[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</div>', '\n', result, flags=re.IGNORECASE)

        # Convert <p> blocks to paragraphs
        result = re.sub(r'<p[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</p>', '\n', result, flags=re.IGNORECASE)

        # Handle lists
        result = re.sub(r'<ul[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</ul>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'<ol[^>]*>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'</ol>', '\n', result, flags=re.IGNORECASE)
        result = re.sub(r'<li[^>]*>', '• ', result, flags=re.IGNORECASE)
        result = re.sub(r'</li>', '\n', result, flags=re.IGNORECASE)

        # Convert common formatting tags
        result = re.sub(r'<strong[^>]*>', '<b>', result, flags=re.IGNORECASE)
        result = re.sub(r'</strong>', '</b>', result, flags=re.IGNORECASE)
        result = re.sub(r'<em[^>]*>', '<i>', result, flags=re.IGNORECASE)
        result = re.sub(r'</em>', '</i>', result, flags=re.IGNORECASE)
        result = re.sub(r'<u[^>]*>', '<u>', result, flags=re.IGNORECASE)
        result = re.sub(r'<(s|del)[^>]*>', '<strike>', result, flags=re.IGNORECASE)
        result = re.sub(r'</(s|del)>', '</strike>', result, flags=re.IGNORECASE)

        # Remove remaining span tags (without style)
        result = re.sub(r'<span[^>]*>', '', result, flags=re.IGNORECASE)
        result = re.sub(r'</span>', '', result, flags=re.IGNORECASE)

        # Remove unsupported HTML tags but keep allowed ones
        def remove_unsupported_tags(match):
            tag = match.group(1).lower().lstrip('/')
            if tag in ['b', 'i', 'u', 'strike', 'br', 'font', 'super', 'sub']:
                return match.group(0)
            return ''

        result = re.sub(r'<(/?\w+)[^>]*>', remove_unsupported_tags, result)

        # Clean up multiple consecutive newlines
        result = re.sub(r'\n{3,}', '\n\n', result)

        # Trim whitespace from lines but preserve paragraph breaks
        lines = result.split('\n')
        result = '\n'.join(line.strip() for line in lines)

        # Final cleanup
        result = result.strip()

        return result

    def _html_to_reportlab(self, html_content: str) -> str:
        """Legacy method - calls the styled version."""
        return self._html_to_reportlab_styled(html_content)

    # ============ Letterhead Library Methods ============

    async def get_letterheads(self, include_archived: bool = False) -> List[dict]:
        """Get all letterheads (summaries only, no full image data)."""
        query = select(Letterhead)
        if not include_archived:
            query = query.where(Letterhead.is_archived == False)
        query = query.order_by(Letterhead.is_default.desc(), Letterhead.created_at.desc())

        result = await self.db.execute(query)
        letterheads = result.scalars().all()
        return [lh.to_summary_dict() for lh in letterheads]

    async def get_letterhead(self, letterhead_id: int) -> Optional[dict]:
        """Get a single letterhead with full image data."""
        query = select(Letterhead).where(Letterhead.id == letterhead_id)
        result = await self.db.execute(query)
        letterhead = result.scalar_one_or_none()
        if letterhead:
            return letterhead.to_dict()
        return None

    async def create_letterhead(self, data: dict) -> dict:
        """Create a new letterhead."""
        import base64
        from PIL import Image
        from io import BytesIO

        image_data = data.get("image_data")
        if not image_data:
            raise ValueError("image_data is required")

        # Generate thumbnail
        thumbnail_data = None
        width = None
        height = None

        try:
            # Remove data URL prefix if present
            if "base64," in image_data:
                image_data_clean = image_data.split("base64,")[1]
            else:
                image_data_clean = image_data

            # Decode and get image info
            img_bytes = base64.b64decode(image_data_clean)
            img = Image.open(BytesIO(img_bytes))
            width, height = img.size

            # Generate thumbnail (max 200px width)
            thumb_width = 200
            thumb_height = int((thumb_width / width) * height)
            img_thumb = img.copy()
            img_thumb.thumbnail((thumb_width, thumb_height), Image.Resampling.LANCZOS)

            # Convert thumbnail to base64
            thumb_buffer = BytesIO()
            img_format = img.format or "PNG"
            img_thumb.save(thumb_buffer, format=img_format)
            thumb_buffer.seek(0)
            thumb_base64 = base64.b64encode(thumb_buffer.getvalue()).decode()

            # Reconstruct data URL for thumbnail
            mime_type = f"image/{img_format.lower()}"
            thumbnail_data = f"data:{mime_type};base64,{thumb_base64}"

        except Exception as e:
            print(f"Error processing image for thumbnail: {e}")
            # Continue without thumbnail

        letterhead = Letterhead(
            name=data.get("name", "Untitled Letterhead"),
            description=data.get("description"),
            image_data=image_data,
            thumbnail_data=thumbnail_data,
            width=width,
            height=height,
            is_default=data.get("is_default", False),
        )

        self.db.add(letterhead)
        await self.db.flush()  # Get auto-generated ID without ending transaction
        result = letterhead.to_dict()  # Convert while still in session
        await self.db.commit()

        return result

    async def update_letterhead(self, letterhead_id: int, data: dict) -> Optional[dict]:
        """Update a letterhead's name, description, or default status."""
        query = select(Letterhead).where(Letterhead.id == letterhead_id)
        result = await self.db.execute(query)
        letterhead = result.scalar_one_or_none()

        if not letterhead:
            return None

        if "name" in data:
            letterhead.name = data["name"]
        if "description" in data:
            letterhead.description = data["description"]
        if "is_default" in data:
            # If setting as default, unset other defaults
            if data["is_default"]:
                await self.db.execute(
                    update(Letterhead).values(is_default=False)
                )
            letterhead.is_default = data["is_default"]

        await self.db.flush()
        result = letterhead.to_dict()
        await self.db.commit()

        return result

    async def delete_letterhead(self, letterhead_id: int) -> bool:
        """Archive a letterhead (soft delete)."""
        query = select(Letterhead).where(Letterhead.id == letterhead_id)
        result = await self.db.execute(query)
        letterhead = result.scalar_one_or_none()

        if not letterhead:
            return False

        letterhead.is_archived = True
        await self.db.commit()

        return True

    # ============ Custom Placeholder Methods ============

    async def get_custom_placeholders(self, include_inactive: bool = False) -> List[dict]:
        """Get all custom placeholders."""
        query = select(CustomPlaceholder)
        if not include_inactive:
            query = query.where(CustomPlaceholder.is_active == True)
        query = query.order_by(CustomPlaceholder.name)

        result = await self.db.execute(query)
        placeholders = result.scalars().all()

        return [p.to_dict() for p in placeholders]

    async def get_custom_placeholder(self, placeholder_id: int) -> Optional[dict]:
        """Get a single custom placeholder by ID."""
        query = select(CustomPlaceholder).where(CustomPlaceholder.id == placeholder_id)
        result = await self.db.execute(query)
        placeholder = result.scalar_one_or_none()

        if not placeholder:
            return None

        return placeholder.to_dict()

    async def create_custom_placeholder(self, data: dict) -> dict:
        """Create a new custom placeholder."""
        name = data.get("name", "").strip().lower()

        # Validate name format (lowercase, underscores, alphanumeric)
        if not name:
            raise ValueError("Placeholder name is required")
        if not re.match(r'^[a-z][a-z0-9_]*$', name):
            raise ValueError("Placeholder name must start with a letter and contain only lowercase letters, numbers, and underscores")

        # Check for duplicate name
        existing = await self.db.execute(
            select(CustomPlaceholder).where(CustomPlaceholder.name == name)
        )
        if existing.scalar_one_or_none():
            raise ValueError(f"A placeholder with name '{name}' already exists")

        placeholder = CustomPlaceholder(
            name=name,
            display_name=data.get("display_name") or name.replace("_", " ").title(),
            description=data.get("description"),
            scope=data.get("scope", "global"),
            input_type=data.get("input_type", "text"),
            default_value=data.get("default_value"),
            is_active=True,
        )

        self.db.add(placeholder)
        await self.db.flush()
        result = placeholder.to_dict()
        await self.db.commit()

        return result

    async def update_custom_placeholder(self, placeholder_id: int, data: dict) -> Optional[dict]:
        """Update a custom placeholder."""
        query = select(CustomPlaceholder).where(CustomPlaceholder.id == placeholder_id)
        result = await self.db.execute(query)
        placeholder = result.scalar_one_or_none()

        if not placeholder:
            return None

        # Check for name uniqueness if changing name
        if "name" in data and data["name"] != placeholder.name:
            new_name = data["name"].strip().lower()
            if not re.match(r'^[a-z][a-z0-9_]*$', new_name):
                raise ValueError("Placeholder name must start with a letter and contain only lowercase letters, numbers, and underscores")
            existing = await self.db.execute(
                select(CustomPlaceholder).where(
                    CustomPlaceholder.name == new_name,
                    CustomPlaceholder.id != placeholder_id
                )
            )
            if existing.scalar_one_or_none():
                raise ValueError(f"A placeholder with name '{new_name}' already exists")
            placeholder.name = new_name

        if "display_name" in data:
            placeholder.display_name = data["display_name"]
        if "description" in data:
            placeholder.description = data["description"]
        if "scope" in data:
            placeholder.scope = data["scope"]
        if "input_type" in data:
            placeholder.input_type = data["input_type"]
        if "default_value" in data:
            placeholder.default_value = data["default_value"]
        if "is_active" in data:
            placeholder.is_active = data["is_active"]

        await self.db.flush()
        result = placeholder.to_dict()
        await self.db.commit()

        return result

    async def delete_custom_placeholder(self, placeholder_id: int) -> bool:
        """Deactivate a custom placeholder (soft delete)."""
        query = select(CustomPlaceholder).where(CustomPlaceholder.id == placeholder_id)
        result = await self.db.execute(query)
        placeholder = result.scalar_one_or_none()

        if not placeholder:
            return False

        placeholder.is_active = False
        await self.db.commit()

        return True
