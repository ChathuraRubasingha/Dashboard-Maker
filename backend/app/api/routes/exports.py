"""
Export API Routes

Provides endpoints for exporting visualization data to Excel/CSV
with unlimited rows (bypassing Metabase's row limits).
"""

from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.responses import StreamingResponse
from typing import Optional, Dict, Any
from pydantic import BaseModel
import io

from app.core.security import verify_api_key
from app.services.export_service import export_service
from app.services.visualization import VisualizationService
from app.core.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession


router = APIRouter()


# ==================== Request Models ====================


class ExportRequest(BaseModel):
    """Request body for custom export."""
    database_id: int
    mbql_query: Optional[Dict[str, Any]] = None
    native_query: Optional[str] = None
    column_labels: Optional[Dict[str, str]] = None
    filename: Optional[str] = "export"


class VisualizationExportRequest(BaseModel):
    """Request body for visualization export."""
    column_labels: Optional[Dict[str, str]] = None
    filename: Optional[str] = None


# ==================== Helper Functions ====================


def get_content_type(format: str) -> str:
    """Get content type for export format."""
    if format == "xlsx":
        return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif format == "csv":
        return "text/csv; charset=utf-8"
    return "application/octet-stream"


def get_filename(name: str, format: str) -> str:
    """Generate export filename."""
    # Sanitize filename
    safe_name = "".join(c if c.isalnum() or c in " -_" else "_" for c in name)
    return f"{safe_name}.{format}"


# ==================== Export Endpoints ====================


@router.post("/query/excel")
async def export_query_to_excel(
    request: ExportRequest,
    streaming: bool = Query(False, description="Use streaming for large datasets"),
    _api_key: str = Depends(verify_api_key),
):
    """
    Export a query result to Excel.

    For large datasets (>100k rows), set streaming=true for better memory efficiency.
    """
    try:
        if streaming:
            excel_file = await export_service.export_to_excel_streaming(
                database_id=request.database_id,
                mbql_query=request.mbql_query,
                native_query=request.native_query,
                column_labels=request.column_labels,
            )
        else:
            excel_file = await export_service.export_to_excel(
                database_id=request.database_id,
                mbql_query=request.mbql_query,
                native_query=request.native_query,
                column_labels=request.column_labels,
            )

        filename = get_filename(request.filename or "export", "xlsx")

        return StreamingResponse(
            excel_file,
            media_type=get_content_type("xlsx"),
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Export failed: {str(e)}"
        )


@router.post("/query/csv")
async def export_query_to_csv(
    request: ExportRequest,
    streaming: bool = Query(False, description="Use streaming for large datasets"),
    _api_key: str = Depends(verify_api_key),
):
    """
    Export a query result to CSV.

    For large datasets (>100k rows), set streaming=true for better memory efficiency.
    """
    try:
        if streaming:
            csv_file = await export_service.export_to_csv_streaming(
                database_id=request.database_id,
                mbql_query=request.mbql_query,
                native_query=request.native_query,
                column_labels=request.column_labels,
            )
            # BytesIO for streaming
            content = csv_file
        else:
            csv_file = await export_service.export_to_csv(
                database_id=request.database_id,
                mbql_query=request.mbql_query,
                native_query=request.native_query,
                column_labels=request.column_labels,
            )
            # Convert StringIO to BytesIO
            content = io.BytesIO(csv_file.getvalue().encode('utf-8'))

        filename = get_filename(request.filename or "export", "csv")

        return StreamingResponse(
            content,
            media_type=get_content_type("csv"),
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Export failed: {str(e)}"
        )


@router.post("/visualization/{visualization_id}/excel")
async def export_visualization_to_excel(
    visualization_id: int,
    request: Optional[VisualizationExportRequest] = None,
    streaming: bool = Query(False, description="Use streaming for large datasets"),
    db: AsyncSession = Depends(get_db),
    _api_key: str = Depends(verify_api_key),
):
    """
    Export a visualization to Excel with unlimited rows.

    This bypasses Metabase's row limits by querying the database directly.
    """
    # Get visualization
    viz_service = VisualizationService(db)
    viz = await viz_service.get_visualization(visualization_id)
    if not viz:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Visualization not found"
        )

    if not viz.database_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no database configured"
        )

    # Prepare query
    mbql_query = None
    native_query = None

    if viz.query_type == "mbql" and viz.mbql_query:
        mbql_query = viz.mbql_query
    elif viz.query_type == "native" and viz.native_query:
        native_query = viz.native_query
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no valid query"
        )

    # Get column labels from customization
    column_labels = {}
    if request and request.column_labels:
        column_labels = request.column_labels
    elif viz.customization and viz.customization.custom_labels:
        column_labels = viz.customization.custom_labels

    try:
        if streaming:
            excel_file = await export_service.export_to_excel_streaming(
                database_id=viz.database_id,
                mbql_query=mbql_query,
                native_query=native_query,
                column_labels=column_labels,
                sheet_name=viz.name[:31] if viz.name else "Data",  # Excel sheet name limit
            )
        else:
            excel_file = await export_service.export_to_excel(
                database_id=viz.database_id,
                mbql_query=mbql_query,
                native_query=native_query,
                column_labels=column_labels,
                sheet_name=viz.name[:31] if viz.name else "Data",
            )

        filename = get_filename(
            request.filename if request and request.filename else viz.name,
            "xlsx"
        )

        return StreamingResponse(
            excel_file,
            media_type=get_content_type("xlsx"),
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Export failed: {str(e)}"
        )


@router.post("/visualization/{visualization_id}/csv")
async def export_visualization_to_csv(
    visualization_id: int,
    request: Optional[VisualizationExportRequest] = None,
    streaming: bool = Query(False, description="Use streaming for large datasets"),
    db: AsyncSession = Depends(get_db),
    _api_key: str = Depends(verify_api_key),
):
    """
    Export a visualization to CSV with unlimited rows.

    This bypasses Metabase's row limits by querying the database directly.
    """
    # Get visualization
    viz_service = VisualizationService(db)
    viz = await viz_service.get_visualization(visualization_id)
    if not viz:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Visualization not found"
        )

    if not viz.database_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no database configured"
        )

    # Prepare query
    mbql_query = None
    native_query = None

    if viz.query_type == "mbql" and viz.mbql_query:
        mbql_query = viz.mbql_query
    elif viz.query_type == "native" and viz.native_query:
        native_query = viz.native_query
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no valid query"
        )

    # Get column labels from customization
    column_labels = {}
    if request and request.column_labels:
        column_labels = request.column_labels
    elif viz.customization and viz.customization.custom_labels:
        column_labels = viz.customization.custom_labels

    try:
        if streaming:
            csv_file = await export_service.export_to_csv_streaming(
                database_id=viz.database_id,
                mbql_query=mbql_query,
                native_query=native_query,
                column_labels=column_labels,
            )
            content = csv_file
        else:
            csv_file = await export_service.export_to_csv(
                database_id=viz.database_id,
                mbql_query=mbql_query,
                native_query=native_query,
                column_labels=column_labels,
            )
            content = io.BytesIO(csv_file.getvalue().encode('utf-8'))

        filename = get_filename(
            request.filename if request and request.filename else viz.name,
            "csv"
        )

        return StreamingResponse(
            content,
            media_type=get_content_type("csv"),
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Export failed: {str(e)}"
        )


@router.get("/visualization/{visualization_id}/row-count")
async def get_visualization_row_count(
    visualization_id: int,
    db: AsyncSession = Depends(get_db),
    _api_key: str = Depends(verify_api_key),
):
    """
    Get the total row count for a visualization.

    Useful to determine if direct export should be used (>2000 rows).
    """
    # Get visualization
    viz_service = VisualizationService(db)
    viz = await viz_service.get_visualization(visualization_id)
    if not viz:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Visualization not found"
        )

    if not viz.database_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no database configured"
        )

    # Prepare query
    mbql_query = None
    native_query = None

    if viz.query_type == "mbql" and viz.mbql_query:
        mbql_query = viz.mbql_query
    elif viz.query_type == "native" and viz.native_query:
        native_query = viz.native_query
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Visualization has no valid query"
        )

    try:
        row_count = await export_service.get_row_count(
            database_id=viz.database_id,
            mbql_query=mbql_query,
            native_query=native_query,
        )

        return {
            "visualization_id": visualization_id,
            "row_count": row_count,
            "exceeds_metabase_limit": row_count > 2000,
            "recommended_export_method": "direct" if row_count > 2000 else "metabase"
        }

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to get row count: {str(e)}"
        )
