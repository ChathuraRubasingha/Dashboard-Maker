from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from io import BytesIO

from app.core.database import get_tenant_db
from app.core.security import verify_api_key
from app.services.letter_service import LetterService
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
    VisualizationColumnsResponse,
)

router = APIRouter()


# ============ Template CRUD Endpoints ============

@router.get("/templates", response_model=List[LetterTemplateListResponse])
async def list_templates(
    include_archived: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """List all letter templates."""
    service = LetterService(db)
    templates = await service.get_templates(include_archived=include_archived)
    return templates


@router.post("/templates", response_model=LetterTemplateResponse)
async def create_template(
    data: LetterTemplateCreate,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Create a new letter template."""
    try:
        service = LetterService(db)
        template = await service.create_template(data)
        return template
    except Exception as e:
        import traceback
        print(f"Error creating template: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/templates/{template_id}", response_model=LetterTemplateResponse)
async def get_template(
    template_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get a single letter template by ID."""
    service = LetterService(db)
    template = await service.get_template(template_id)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    return template


@router.put("/templates/{template_id}", response_model=LetterTemplateResponse)
async def update_template(
    template_id: int,
    data: LetterTemplateUpdate,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Update a letter template."""
    try:
        service = LetterService(db)
        template = await service.update_template(template_id, data)
        if not template:
            raise HTTPException(status_code=404, detail="Template not found")
        return template
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"Error updating template: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/templates/{template_id}")
async def delete_template(
    template_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Delete a letter template."""
    service = LetterService(db)
    success = await service.delete_template(template_id)
    if not success:
        raise HTTPException(status_code=404, detail="Template not found")
    return {"message": "Template deleted successfully"}


@router.post("/templates/{template_id}/duplicate", response_model=LetterTemplateResponse)
async def duplicate_template(
    template_id: int,
    name: str = Query(None, description="New name for duplicated template"),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Duplicate a letter template."""
    service = LetterService(db)
    template = await service.duplicate_template(template_id, name)
    if not template:
        raise HTTPException(status_code=404, detail="Template not found")
    return template


# ============ Table Column Endpoints ============

@router.get("/templates/{template_id}/columns", response_model=TableColumnsResponse)
async def get_template_columns(
    template_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get available columns for the template's data source table."""
    service = LetterService(db)
    columns = await service.get_template_columns(template_id)
    if columns is None:
        raise HTTPException(status_code=404, detail="Template not found or no data source configured")
    return columns


@router.get("/databases/{database_id}/tables/{table_id}/columns", response_model=TableColumnsResponse)
async def get_table_columns(
    database_id: int,
    table_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get columns for a specific database table."""
    service = LetterService(db)
    columns = await service.get_table_columns(database_id, table_id)
    if columns is None:
        raise HTTPException(status_code=404, detail="Table not found")
    return columns


# ============ Visualization Column Endpoints ============

@router.get("/visualizations/{visualization_id}/columns", response_model=VisualizationColumnsResponse)
async def get_visualization_columns(
    visualization_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get columns from a visualization's query result."""
    service = LetterService(db)
    try:
        columns = await service.get_visualization_columns(visualization_id)
        if columns is None:
            raise HTTPException(status_code=404, detail=f"Visualization {visualization_id} not found or has no columns")
        return columns
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in get_visualization_columns: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=str(e))


# ============ Available Records Endpoint ============

@router.get("/available-records")
async def get_available_records(
    template_id: int,
    id_column: str,
    search: str = "",
    filter_column: str = None,
    filter_operator: str = None,
    filter_value: str = None,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get available records from template's data source for selection dropdown."""
    service = LetterService(db)
    try:
        records = await service.get_available_records(
            template_id=template_id,
            id_column=id_column,
            search=search,
            filter_column=filter_column,
            filter_operator=filter_operator,
            filter_value=filter_value
        )
        return {"records": records}
    except Exception as e:
        import traceback
        print(f"Error fetching available records: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ============ Letter Generation Endpoints ============

@router.post("/preview", response_model=LetterPreviewResponse)
async def preview_letter(
    data: LetterPreviewRequest,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Generate a preview of the letter with sample data."""
    service = LetterService(db)
    preview = await service.preview_letter(data)
    if preview is None:
        raise HTTPException(status_code=404, detail="Template not found")
    return preview


@router.post("/preview-pdf", response_model=LetterPdfPreviewResponse)
async def preview_letter_pdf(
    data: LetterPdfPreviewRequest,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Generate a PDF preview of the letter for a specific employee."""
    try:
        service = LetterService(db)
        result = await service.preview_letter_pdf(data)
        return result
    except Exception as e:
        import traceback
        print(f"Error generating PDF preview: {e}")
        print(traceback.format_exc())
        return LetterPdfPreviewResponse(
            success=False,
            error=str(e)
        )


@router.post("/generate", response_model=LetterGenerateResponse)
async def generate_letters(
    data: LetterGenerateRequest,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Generate letters (single or bulk)."""
    try:
        service = LetterService(db)
        result = await service.generate_letters(data)
        return result
    except Exception as e:
        import traceback
        print(f"Error generating letters: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/generate/{job_id}/download")
async def download_generated_letters(
    job_id: str,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Download generated letters (PDF or ZIP for bulk)."""
    try:
        service = LetterService(db)
        result = await service.get_generated_file(job_id)

        if result is None:
            raise HTTPException(status_code=404, detail="Generated file not found or expired")

        file_data, filename, content_type = result

        return StreamingResponse(
            BytesIO(file_data),
            media_type=content_type,
            headers={
                "Content-Disposition": f'attachment; filename="{filename}"'
            }
        )
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"Error downloading generated file: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


# ============ Letterhead Library Endpoints ============

@router.get("/letterheads")
async def list_letterheads(
    include_archived: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """List all letterheads (returns summaries without full image data)."""
    service = LetterService(db)
    letterheads = await service.get_letterheads(include_archived=include_archived)
    return letterheads


@router.get("/letterheads/{letterhead_id}")
async def get_letterhead(
    letterhead_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get a single letterhead with full image data."""
    service = LetterService(db)
    letterhead = await service.get_letterhead(letterhead_id)
    if not letterhead:
        raise HTTPException(status_code=404, detail="Letterhead not found")
    return letterhead


@router.post("/letterheads")
async def create_letterhead(
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Upload a new letterhead to the library."""
    try:
        service = LetterService(db)
        letterhead = await service.create_letterhead(data)
        return letterhead
    except Exception as e:
        import traceback
        print(f"Error creating letterhead: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/letterheads/{letterhead_id}")
async def update_letterhead(
    letterhead_id: int,
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Update a letterhead's name or description."""
    try:
        service = LetterService(db)
        letterhead = await service.update_letterhead(letterhead_id, data)
        if not letterhead:
            raise HTTPException(status_code=404, detail="Letterhead not found")
        return letterhead
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/letterheads/{letterhead_id}")
async def delete_letterhead(
    letterhead_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Delete (archive) a letterhead."""
    try:
        service = LetterService(db)
        success = await service.delete_letterhead(letterhead_id)
        if not success:
            raise HTTPException(status_code=404, detail="Letterhead not found")
        return {"success": True}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ Custom Placeholders Library Endpoints ============

@router.get("/custom-placeholders")
async def list_custom_placeholders(
    include_inactive: bool = Query(False),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """List all custom placeholders."""
    service = LetterService(db)
    placeholders = await service.get_custom_placeholders(include_inactive=include_inactive)
    return placeholders


@router.get("/custom-placeholders/{placeholder_id}")
async def get_custom_placeholder(
    placeholder_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get a single custom placeholder."""
    service = LetterService(db)
    placeholder = await service.get_custom_placeholder(placeholder_id)
    if not placeholder:
        raise HTTPException(status_code=404, detail="Custom placeholder not found")
    return placeholder


@router.post("/custom-placeholders")
async def create_custom_placeholder(
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Create a new custom placeholder."""
    try:
        service = LetterService(db)
        placeholder = await service.create_custom_placeholder(data)
        return placeholder
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        import traceback
        print(f"Error creating custom placeholder: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/custom-placeholders/{placeholder_id}")
async def update_custom_placeholder(
    placeholder_id: int,
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Update a custom placeholder."""
    try:
        service = LetterService(db)
        placeholder = await service.update_custom_placeholder(placeholder_id, data)
        if not placeholder:
            raise HTTPException(status_code=404, detail="Custom placeholder not found")
        return placeholder
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/custom-placeholders/{placeholder_id}")
async def delete_custom_placeholder(
    placeholder_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Delete (deactivate) a custom placeholder."""
    try:
        service = LetterService(db)
        success = await service.delete_custom_placeholder(placeholder_id)
        if not success:
            raise HTTPException(status_code=404, detail="Custom placeholder not found")
        return {"success": True}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ Letter Data Source Configuration Endpoints ============

@router.get("/data-source")
async def get_data_source_config(
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get the letter data source configuration."""
    from app.services.letter_data_source_service import LetterDataSourceService
    service = LetterDataSourceService(db)
    config = await service.get_config()
    return config or {"configured": False}


@router.post("/data-source")
async def create_or_update_data_source(
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Create or update the letter data source configuration."""
    from app.services.letter_data_source_service import LetterDataSourceService
    try:
        service = LetterDataSourceService(db)
        config = await service.create_or_update_config(
            base_database_id=data.get("base_database_id"),
            base_table_id=data.get("base_table_id"),
            base_table_name=data.get("base_table_name", "emp_basic"),
            employee_id_column=data.get("employee_id_column", "emp_id"),
            employee_name_column=data.get("employee_name_column", "emp_name"),
            extended_visualization_id=data.get("extended_visualization_id"),
            available_columns=data.get("available_columns"),
        )
        return config
    except Exception as e:
        import traceback
        print(f"Error configuring data source: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/data-source/columns")
async def get_data_source_columns(
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get available columns from the letter data source."""
    from app.services.letter_data_source_service import LetterDataSourceService
    service = LetterDataSourceService(db)
    columns = await service.get_available_columns()
    return {"columns": columns}


@router.get("/data-source/employees")
async def get_data_source_employees(
    limit: int = Query(100),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get employee data from the letter data source."""
    from app.services.letter_data_source_service import LetterDataSourceService
    service = LetterDataSourceService(db)
    data = await service.get_employee_data(limit=limit, offset=offset)
    return data


@router.put("/data-source/extended-visualization/{visualization_id}")
async def set_extended_visualization(
    visualization_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Set the extended visualization for the data source."""
    from app.services.letter_data_source_service import LetterDataSourceService
    try:
        service = LetterDataSourceService(db)
        config = await service.update_extended_visualization(visualization_id)
        return config
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/data-source/extended-visualization")
async def remove_extended_visualization(
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Remove the extended visualization from the data source."""
    from app.services.letter_data_source_service import LetterDataSourceService
    try:
        service = LetterDataSourceService(db)
        config = await service.remove_extended_visualization()
        return config
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ Generated Letters Endpoints ============

@router.get("/generated")
async def list_generated_letters(
    status: str = Query(None, description="Filter by status: not_issued, issued"),
    template_id: int = Query(None),
    employee_id: str = Query(None),
    search: str = Query(None),
    limit: int = Query(50),
    offset: int = Query(0),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """List all generated letters with optional filtering."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    result = await service.list_letters(
        status=status,
        template_id=template_id,
        employee_id=employee_id,
        search=search,
        limit=limit,
        offset=offset,
    )
    return result


@router.get("/generated/counts")
async def get_generated_letter_counts(
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get counts of generated letters by status."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    counts = await service.get_counts_by_status()
    return counts


@router.get("/generated/{letter_id}")
async def get_generated_letter(
    letter_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Get a single generated letter by ID."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    letter = await service.get_letter(letter_id)
    if not letter:
        raise HTTPException(status_code=404, detail="Generated letter not found")
    return letter


@router.get("/generated/{letter_id}/pdf")
async def download_generated_letter_pdf(
    letter_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Download the PDF for a generated letter."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    letter = await service.get_letter(letter_id)
    if not letter:
        raise HTTPException(status_code=404, detail="Generated letter not found")

    pdf_data = await service.get_letter_pdf(letter_id)
    if not pdf_data:
        raise HTTPException(status_code=404, detail="PDF not found")

    return StreamingResponse(
        BytesIO(pdf_data),
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{letter.get("pdf_filename", f"letter_{letter_id}.pdf")}"'
        }
    )


@router.post("/generated")
async def save_generated_letters(
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Save generated letters to the database."""
    from app.services.generated_letter_service import GeneratedLetterService
    try:
        service = GeneratedLetterService(db)
        letters_data = data.get("letters", [])
        status = data.get("status", "not_issued")

        if not letters_data:
            raise HTTPException(status_code=400, detail="No letters provided")

        results = await service.create_letters_batch(letters_data, status=status)
        return {"success": True, "letters": results, "count": len(results)}
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        print(f"Error saving generated letters: {e}")
        print(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))


@router.patch("/generated/{letter_id}/issue")
async def issue_letter(
    letter_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Issue a generated letter (change status to issued)."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    letter = await service.issue_letter(letter_id)
    if not letter:
        raise HTTPException(status_code=404, detail="Generated letter not found")
    return letter


@router.post("/generated/issue-batch")
async def issue_letters_batch(
    data: dict,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Issue multiple generated letters at once."""
    from app.services.generated_letter_service import GeneratedLetterService
    try:
        service = GeneratedLetterService(db)
        letter_ids = data.get("letter_ids", [])
        if not letter_ids:
            raise HTTPException(status_code=400, detail="No letter IDs provided")

        results = await service.issue_letters_batch(letter_ids)
        return {"success": True, "letters": results, "count": len(results)}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/generated/{letter_id}")
async def delete_generated_letter(
    letter_id: int,
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """Delete a generated letter (only if not issued)."""
    from app.services.generated_letter_service import GeneratedLetterService
    try:
        service = GeneratedLetterService(db)
        success = await service.delete_letter(letter_id)
        if not success:
            raise HTTPException(status_code=404, detail="Generated letter not found")
        return {"success": True}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============ External API Endpoints (for other systems) ============

@router.get("/external/employees/{employee_id}/letters")
async def get_employee_letters_external(
    employee_id: str,
    status: str = Query("issued", description="Filter by status"),
    db: AsyncSession = Depends(get_tenant_db),
    _: str = Depends(verify_api_key)
):
    """External API: Get all letters for an employee."""
    from app.services.generated_letter_service import GeneratedLetterService
    service = GeneratedLetterService(db)
    letters = await service.get_letters_by_employee(employee_id, status=status)
    return {
        "employee_id": employee_id,
        "letters": letters,
        "count": len(letters)
    }
