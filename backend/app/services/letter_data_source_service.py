"""
Letter Data Source Service

Manages the letter data source configuration (singleton per tenant).
Handles CRUD operations for the data source config.
"""
from typing import Optional, List, Dict, Any
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.models.letter_data_source import LetterDataSource
from app.models.visualization import Visualization
from app.services.metabase import MetabaseService


class LetterDataSourceService:
    """Service for managing letter data source configuration."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.metabase = MetabaseService()

    async def get_config(self) -> Optional[Dict[str, Any]]:
        """Get the current letter data source configuration."""
        result = await self.db.execute(select(LetterDataSource).limit(1))
        config = result.scalar_one_or_none()
        return config.to_dict() if config else None

    async def create_or_update_config(
        self,
        base_database_id: int,
        base_table_id: int,
        base_table_name: str = "emp_basic",
        employee_id_column: str = "emp_id",
        employee_name_column: str = "emp_name",
        extended_visualization_id: Optional[int] = None,
        available_columns: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Create or update the letter data source configuration."""
        # Check if config exists
        result = await self.db.execute(select(LetterDataSource).limit(1))
        config = result.scalar_one_or_none()

        if config:
            # Update existing
            config.base_database_id = base_database_id
            config.base_table_id = base_table_id
            config.base_table_name = base_table_name
            config.employee_id_column = employee_id_column
            config.employee_name_column = employee_name_column
            config.extended_visualization_id = extended_visualization_id
            config.available_columns = available_columns or []
        else:
            # Create new
            config = LetterDataSource(
                base_database_id=base_database_id,
                base_table_id=base_table_id,
                base_table_name=base_table_name,
                employee_id_column=employee_id_column,
                employee_name_column=employee_name_column,
                extended_visualization_id=extended_visualization_id,
                available_columns=available_columns or [],
            )
            self.db.add(config)

        await self.db.flush()
        result_dict = config.to_dict()
        await self.db.commit()
        return result_dict

    async def get_available_columns(self) -> List[str]:
        """Get all available columns from the data source (base + extended)."""
        config = await self.get_config()
        if not config:
            return []

        columns = []

        # Get base table columns from Metabase
        if config.get("base_database_id") and config.get("base_table_id"):
            try:
                table_meta = await self.metabase.get_table_metadata(
                    config["base_database_id"],
                    config["base_table_id"]
                )
                if table_meta and "fields" in table_meta:
                    columns.extend([f["name"] for f in table_meta["fields"]])
            except Exception as e:
                print(f"Error fetching base table columns: {e}")

        # Get extended columns from visualization if configured
        if config.get("extended_visualization_id"):
            result = await self.db.execute(
                select(Visualization).where(
                    Visualization.id == config["extended_visualization_id"]
                )
            )
            viz = result.scalar_one_or_none()
            if viz and viz.query_result_columns:
                # Add columns from visualization that aren't already in base
                for col in viz.query_result_columns:
                    if col not in columns:
                        columns.append(col)

        return columns

    async def get_employee_data(
        self,
        filters: Optional[Dict[str, Any]] = None,
        limit: int = 100,
        offset: int = 0,
    ) -> Dict[str, Any]:
        """
        Get employee data from the data source.

        Returns:
            {
                "columns": ["emp_id", "emp_name", ...],
                "rows": [{"emp_id": "E001", "emp_name": "John", ...}, ...],
                "total": 150
            }
        """
        config = await self.get_config()
        if not config:
            return {"columns": [], "rows": [], "total": 0}

        # If extended visualization is configured, use it
        if config.get("extended_visualization_id"):
            result = await self.db.execute(
                select(Visualization).where(
                    Visualization.id == config["extended_visualization_id"]
                )
            )
            viz = result.scalar_one_or_none()
            if viz:
                # Execute the visualization query
                try:
                    query_result = await self.metabase.execute_card_query(
                        viz.metabase_card_id,
                        parameters=filters
                    )
                    if query_result:
                        columns = query_result.get("cols", [])
                        col_names = [c.get("name", c.get("display_name", f"col_{i}"))
                                    for i, c in enumerate(columns)]
                        rows_data = query_result.get("rows", [])

                        # Convert to list of dicts
                        rows = []
                        for row in rows_data[offset:offset + limit]:
                            rows.append(dict(zip(col_names, row)))

                        return {
                            "columns": col_names,
                            "rows": rows,
                            "total": len(rows_data)
                        }
                except Exception as e:
                    print(f"Error executing visualization query: {e}")

        # Fall back to base table query
        if config.get("base_database_id") and config.get("base_table_id"):
            try:
                # Use Metabase to query the table
                query_result = await self.metabase.query_table(
                    config["base_database_id"],
                    config["base_table_id"],
                    limit=limit,
                    offset=offset
                )
                if query_result:
                    columns = query_result.get("cols", [])
                    col_names = [c.get("name", c.get("display_name", f"col_{i}"))
                                for i, c in enumerate(columns)]
                    rows_data = query_result.get("rows", [])

                    rows = []
                    for row in rows_data:
                        rows.append(dict(zip(col_names, row)))

                    return {
                        "columns": col_names,
                        "rows": rows,
                        "total": query_result.get("row_count", len(rows_data))
                    }
            except Exception as e:
                print(f"Error querying base table: {e}")

        return {"columns": [], "rows": [], "total": 0}

    async def update_extended_visualization(
        self,
        visualization_id: int
    ) -> Dict[str, Any]:
        """Update the extended visualization for the data source."""
        result = await self.db.execute(select(LetterDataSource).limit(1))
        config = result.scalar_one_or_none()

        if not config:
            raise ValueError("Data source not configured. Please configure base table first.")

        config.extended_visualization_id = visualization_id

        # Update available columns
        columns = await self.get_available_columns()
        config.available_columns = columns

        await self.db.flush()
        result_dict = config.to_dict()
        await self.db.commit()
        return result_dict

    async def remove_extended_visualization(self) -> Dict[str, Any]:
        """Remove the extended visualization from the data source."""
        result = await self.db.execute(select(LetterDataSource).limit(1))
        config = result.scalar_one_or_none()

        if not config:
            raise ValueError("Data source not configured.")

        config.extended_visualization_id = None

        # Update available columns (back to base only)
        columns = await self.get_available_columns()
        config.available_columns = columns

        await self.db.flush()
        result_dict = config.to_dict()
        await self.db.commit()
        return result_dict
