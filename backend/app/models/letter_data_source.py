from sqlalchemy import Column, Integer, String, DateTime, JSON
from sqlalchemy.sql import func

from app.core.database import Base


class LetterDataSource(Base):
    """
    Letter Data Source Configuration (Singleton per tenant).

    Stores the configuration for employee data source used in letter generation.
    Each organization has exactly ONE data source configuration.

    - Base table: Hardcoded employee table (e.g., "emp_basic")
    - Extended: Optional visualization with JOINs for additional fields
    """
    __tablename__ = "letter_data_sources"

    id = Column(Integer, primary_key=True, index=True)

    # Base employee table configuration (hardcoded table name)
    base_table_name = Column(String(255), default="emp_basic")  # Hardcoded table name
    base_database_id = Column(Integer, nullable=True)  # Metabase database ID
    base_table_id = Column(Integer, nullable=True)  # Metabase table ID

    # Required column mappings
    employee_id_column = Column(String(255), default="emp_id")  # Column for employee ID
    employee_name_column = Column(String(255), default="emp_name")  # Column for employee name

    # Extended fields via visualization (optional)
    # When user wants to JOIN other tables, they create a visualization
    # and we store the visualization_id here
    extended_visualization_id = Column(Integer, nullable=True)

    # Cache of available columns (base + extended)
    # Format: ["emp_id", "emp_name", "email", "dept_name", ...]
    available_columns = Column(JSON, default=[])

    # Metadata
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def to_dict(self):
        return {
            "id": self.id,
            "base_table_name": self.base_table_name,
            "base_database_id": self.base_database_id,
            "base_table_id": self.base_table_id,
            "employee_id_column": self.employee_id_column,
            "employee_name_column": self.employee_name_column,
            "extended_visualization_id": self.extended_visualization_id,
            "available_columns": self.available_columns or [],
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
