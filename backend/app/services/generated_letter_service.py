"""
Generated Letter Service

Manages generated letters - CRUD operations, status changes, PDF storage.
"""
from typing import Optional, List, Dict, Any
from datetime import datetime
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete, func

from app.models.generated_letter import GeneratedLetter
from app.models.letter_template import LetterTemplate


class GeneratedLetterService:
    """Service for managing generated letters."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def create_letter(
        self,
        template_id: int,
        template_name: str,
        employee_id: str,
        employee_name: str,
        field_values: Dict[str, Any],
        pdf_data: bytes,
        pdf_filename: str,
        status: str = "not_issued",
    ) -> Dict[str, Any]:
        """Create a new generated letter."""
        letter = GeneratedLetter(
            template_id=template_id,
            template_name=template_name,
            employee_id=employee_id,
            employee_name=employee_name,
            field_values=field_values,
            pdf_data=pdf_data,
            pdf_filename=pdf_filename,
            status=status,
            issued_at=datetime.now() if status == "issued" else None,
        )
        self.db.add(letter)
        await self.db.flush()
        result = letter.to_dict()
        await self.db.commit()
        return result

    async def create_letters_batch(
        self,
        letters_data: List[Dict[str, Any]],
        status: str = "not_issued",
    ) -> List[Dict[str, Any]]:
        """Create multiple generated letters at once."""
        import base64
        results = []
        issued_at = datetime.now() if status == "issued" else None

        for data in letters_data:
            # Handle PDF data - can be base64 string or bytes
            pdf_data = data.get("pdf_data")
            if isinstance(pdf_data, str):
                # Decode base64 string to bytes
                pdf_data = base64.b64decode(pdf_data)

            letter = GeneratedLetter(
                template_id=data["template_id"],
                template_name=data["template_name"],
                employee_id=data["employee_id"],
                employee_name=data["employee_name"],
                field_values=data.get("field_values", {}),
                pdf_data=pdf_data,
                pdf_filename=data.get("pdf_filename"),
                status=status,
                issued_at=issued_at,
            )
            self.db.add(letter)
            results.append(letter)

        await self.db.flush()
        result_dicts = [l.to_dict() for l in results]
        await self.db.commit()
        return result_dicts

    async def get_letter(
        self,
        letter_id: int,
        include_pdf: bool = False,
    ) -> Optional[Dict[str, Any]]:
        """Get a single generated letter by ID."""
        result = await self.db.execute(
            select(GeneratedLetter).where(GeneratedLetter.id == letter_id)
        )
        letter = result.scalar_one_or_none()
        return letter.to_dict(include_pdf=include_pdf) if letter else None

    async def get_letter_pdf(self, letter_id: int) -> Optional[bytes]:
        """Get the PDF data for a generated letter."""
        result = await self.db.execute(
            select(GeneratedLetter).where(GeneratedLetter.id == letter_id)
        )
        letter = result.scalar_one_or_none()
        return letter.pdf_data if letter else None

    async def list_letters(
        self,
        status: Optional[str] = None,
        template_id: Optional[int] = None,
        employee_id: Optional[str] = None,
        search: Optional[str] = None,
        limit: int = 50,
        offset: int = 0,
    ) -> Dict[str, Any]:
        """List generated letters with optional filtering."""
        query = select(GeneratedLetter)

        # Apply filters
        if status:
            query = query.where(GeneratedLetter.status == status)
        if template_id:
            query = query.where(GeneratedLetter.template_id == template_id)
        if employee_id:
            query = query.where(GeneratedLetter.employee_id == employee_id)
        if search:
            search_pattern = f"%{search}%"
            query = query.where(
                (GeneratedLetter.employee_name.ilike(search_pattern)) |
                (GeneratedLetter.employee_id.ilike(search_pattern)) |
                (GeneratedLetter.template_name.ilike(search_pattern))
            )

        # Get total count
        count_query = select(func.count()).select_from(query.subquery())
        total_result = await self.db.execute(count_query)
        total = total_result.scalar()

        # Apply pagination and ordering
        query = query.order_by(GeneratedLetter.generated_at.desc())
        query = query.offset(offset).limit(limit)

        result = await self.db.execute(query)
        letters = result.scalars().all()

        return {
            "items": [l.to_dict() for l in letters],
            "total": total,
            "limit": limit,
            "offset": offset,
        }

    async def get_letters_by_employee(
        self,
        employee_id: str,
        status: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Get all letters for a specific employee."""
        query = select(GeneratedLetter).where(
            GeneratedLetter.employee_id == employee_id
        )
        if status:
            query = query.where(GeneratedLetter.status == status)

        query = query.order_by(GeneratedLetter.generated_at.desc())

        result = await self.db.execute(query)
        letters = result.scalars().all()
        return [l.to_dict() for l in letters]

    async def issue_letter(self, letter_id: int) -> Optional[Dict[str, Any]]:
        """Change letter status from not_issued to issued."""
        result = await self.db.execute(
            select(GeneratedLetter).where(GeneratedLetter.id == letter_id)
        )
        letter = result.scalar_one_or_none()

        if not letter:
            return None

        if letter.status == "issued":
            return letter.to_dict()  # Already issued

        letter.status = "issued"
        letter.issued_at = datetime.now()

        await self.db.flush()
        result_dict = letter.to_dict()
        await self.db.commit()
        return result_dict

    async def issue_letters_batch(self, letter_ids: List[int]) -> List[Dict[str, Any]]:
        """Issue multiple letters at once."""
        result = await self.db.execute(
            select(GeneratedLetter).where(GeneratedLetter.id.in_(letter_ids))
        )
        letters = result.scalars().all()

        issued_at = datetime.now()
        for letter in letters:
            if letter.status != "issued":
                letter.status = "issued"
                letter.issued_at = issued_at

        await self.db.flush()
        result_dicts = [l.to_dict() for l in letters]
        await self.db.commit()
        return result_dicts

    async def delete_letter(self, letter_id: int) -> bool:
        """Delete a generated letter (only if not issued)."""
        result = await self.db.execute(
            select(GeneratedLetter).where(GeneratedLetter.id == letter_id)
        )
        letter = result.scalar_one_or_none()

        if not letter:
            return False

        if letter.status == "issued":
            raise ValueError("Cannot delete an issued letter")

        await self.db.execute(
            delete(GeneratedLetter).where(GeneratedLetter.id == letter_id)
        )
        await self.db.commit()
        return True

    async def get_counts_by_status(self) -> Dict[str, int]:
        """Get count of letters grouped by status."""
        result = await self.db.execute(
            select(
                GeneratedLetter.status,
                func.count(GeneratedLetter.id)
            ).group_by(GeneratedLetter.status)
        )
        counts = {row[0]: row[1] for row in result.fetchall()}
        return {
            "not_issued": counts.get("not_issued", 0),
            "issued": counts.get("issued", 0),
            "total": sum(counts.values()),
        }
