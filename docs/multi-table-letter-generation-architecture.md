# Multi-Table Letter Generation Architecture

## Overview

This document outlines the architecture for enabling letter templates to use placeholders from multiple database tables, with automatic JOIN query building for both single and bulk letter generation.

---

## Problem Statement

Currently, the Letter Builder only supports placeholders from a single table. Users need to:
1. Select fields from multiple related tables (e.g., `employees`, `departments`, `benefits`)
2. Generate letters where data is automatically fetched and joined
3. Generate bulk letters efficiently with complex multi-table queries

---

## Architecture Solution

### Approach: User-Configured Table Relationships

The recommended approach allows users to:
1. Select a **primary table** (the base table for iteration in bulk generation)
2. Add **related tables** with explicit JOIN conditions
3. Use fields from any configured table as placeholders

This approach provides:
- Full control over relationships
- Support for complex/non-standard schemas
- Clear understanding of data flow
- Efficient query generation

---

## Database Schema Changes

### Updated `letter_templates` Table

```python
# backend/app/models/letter_template.py

class LetterTemplate(Base):
    __tablename__ = "letter_templates"

    id = Column(Integer, primary_key=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    content = Column(Text, nullable=False)
    style = Column(JSON, default={})

    # Legacy single-table fields (kept for backward compatibility)
    database_id = Column(Integer, nullable=True)
    table_id = Column(Integer, nullable=True)
    table_name = Column(String(255), nullable=True)

    # NEW: Multi-table configuration
    data_source_config = Column(JSON, default={})
    # Structure:
    # {
    #     "database_id": 1,
    #     "primary_table": {
    #         "id": 123,
    #         "name": "employees",
    #         "schema": "public",
    #         "alias": "emp",
    #         "primary_key": "id"  # Column used for bulk iteration
    #     },
    #     "joins": [
    #         {
    #             "table": {
    #                 "id": 456,
    #                 "name": "departments",
    #                 "schema": "public",
    #                 "alias": "dept"
    #             },
    #             "type": "LEFT",  # LEFT, INNER, RIGHT
    #             "condition": {
    #                 "left_column": "department_id",  # From primary or previous join
    #                 "left_table_alias": "emp",
    #                 "right_column": "id",
    #                 "right_table_alias": "dept"
    #             }
    #         },
    #         {
    #             "table": {
    #                 "id": 789,
    #                 "name": "benefit_requests",
    #                 "schema": "public",
    #                 "alias": "ben"
    #             },
    #             "type": "LEFT",
    #             "condition": {
    #                 "left_column": "id",
    #                 "left_table_alias": "emp",
    #                 "right_column": "employee_id",
    #                 "right_table_alias": "ben"
    #             }
    #         }
    #     ],
    #     "selected_columns": [
    #         {"table_alias": "emp", "column": "name", "alias": "employee_name"},
    #         {"table_alias": "emp", "column": "email", "alias": "employee_email"},
    #         {"table_alias": "dept", "column": "name", "alias": "department_name"},
    #         {"table_alias": "ben", "column": "request_no", "alias": "benefit_request_no"},
    #         {"table_alias": "ben", "column": "amount", "alias": "benefit_amount"}
    #     ]
    # }

    placeholders = Column(JSON, default=[])
    # Updated structure:
    # [
    #     {
    #         "name": "employee_name",
    #         "type": "database",
    #         "table_alias": "emp",
    #         "column": "name",
    #         "display_name": "Employee Name"
    #     },
    #     {
    #         "name": "department_name",
    #         "type": "database",
    #         "table_alias": "dept",
    #         "column": "name",
    #         "display_name": "Department Name"
    #     },
    #     {
    #         "name": "custom_message",
    #         "type": "manual",
    #         "scope": "per_employee",
    #         "display_name": "Custom Message"
    #     }
    # ]

    page_settings = Column(JSON, default={})
    header_footer = Column(JSON, default={})
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime, default=func.now())
    updated_at = Column(DateTime, onupdate=func.now())
```

### Alembic Migration

```python
# backend/alembic/versions/add_data_source_config_to_letter_templates.py

def upgrade():
    op.add_column('letter_templates',
        sa.Column('data_source_config', sa.JSON(), nullable=True, server_default='{}')
    )

    # Migrate existing single-table configs to new format
    connection = op.get_bind()
    templates = connection.execute(
        sa.text("SELECT id, database_id, table_id, table_name FROM letter_templates WHERE table_id IS NOT NULL")
    ).fetchall()

    for template in templates:
        config = {
            "database_id": template.database_id,
            "primary_table": {
                "id": template.table_id,
                "name": template.table_name,
                "alias": template.table_name[:3] if template.table_name else "t1",
                "primary_key": "id"
            },
            "joins": [],
            "selected_columns": []
        }
        connection.execute(
            sa.text("UPDATE letter_templates SET data_source_config = :config WHERE id = :id"),
            {"config": json.dumps(config), "id": template.id}
        )

def downgrade():
    op.drop_column('letter_templates', 'data_source_config')
```

---

## Backend Implementation

### 1. Query Builder Service

```python
# backend/app/services/query_builder.py

from typing import List, Dict, Any, Optional
from dataclasses import dataclass

@dataclass
class JoinConfig:
    table_id: int
    table_name: str
    schema_name: str
    alias: str
    join_type: str  # LEFT, INNER, RIGHT
    left_column: str
    left_table_alias: str
    right_column: str

@dataclass
class ColumnSelection:
    table_alias: str
    column: str
    alias: str

class QueryBuilder:
    """Builds SQL queries for multi-table letter data retrieval."""

    def __init__(self, data_source_config: Dict[str, Any]):
        self.config = data_source_config
        self.primary_table = data_source_config.get('primary_table', {})
        self.joins = data_source_config.get('joins', [])
        self.selected_columns = data_source_config.get('selected_columns', [])

    def build_select_query(
        self,
        where_conditions: Optional[Dict[str, Any]] = None,
        primary_key_values: Optional[List[Any]] = None,
        limit: Optional[int] = None
    ) -> str:
        """
        Build a SELECT query with JOINs.

        Args:
            where_conditions: Additional WHERE clauses {column: value}
            primary_key_values: List of primary key values for bulk fetch
            limit: Maximum rows to return

        Returns:
            SQL query string
        """
        # Build SELECT clause
        select_columns = self._build_select_columns()

        # Build FROM clause with primary table
        primary = self.primary_table
        schema_prefix = f'"{primary.get("schema", "public")}".' if primary.get("schema") else ""
        from_clause = f'{schema_prefix}"{primary["name"]}" AS {primary["alias"]}'

        # Build JOIN clauses
        join_clauses = self._build_join_clauses()

        # Build WHERE clause
        where_clause = self._build_where_clause(where_conditions, primary_key_values)

        # Assemble query
        query = f"SELECT {select_columns}\nFROM {from_clause}"

        if join_clauses:
            query += f"\n{join_clauses}"

        if where_clause:
            query += f"\nWHERE {where_clause}"

        if limit:
            query += f"\nLIMIT {limit}"

        return query

    def build_count_query(self, where_conditions: Optional[Dict[str, Any]] = None) -> str:
        """Build a COUNT query to get total records for bulk generation."""
        primary = self.primary_table
        schema_prefix = f'"{primary.get("schema", "public")}".' if primary.get("schema") else ""

        query = f'SELECT COUNT(DISTINCT {primary["alias"]}.{primary.get("primary_key", "id")})\n'
        query += f'FROM {schema_prefix}"{primary["name"]}" AS {primary["alias"]}'

        join_clauses = self._build_join_clauses()
        if join_clauses:
            query += f"\n{join_clauses}"

        if where_conditions:
            where_clause = self._build_where_clause(where_conditions, None)
            query += f"\nWHERE {where_clause}"

        return query

    def build_primary_keys_query(
        self,
        where_conditions: Optional[Dict[str, Any]] = None,
        limit: Optional[int] = None,
        offset: Optional[int] = None
    ) -> str:
        """Build query to get list of primary keys for batch processing."""
        primary = self.primary_table
        pk_column = primary.get("primary_key", "id")
        schema_prefix = f'"{primary.get("schema", "public")}".' if primary.get("schema") else ""

        query = f'SELECT DISTINCT {primary["alias"]}.{pk_column}\n'
        query += f'FROM {schema_prefix}"{primary["name"]}" AS {primary["alias"]}'

        join_clauses = self._build_join_clauses()
        if join_clauses:
            query += f"\n{join_clauses}"

        if where_conditions:
            where_clause = self._build_where_clause(where_conditions, None)
            query += f"\nWHERE {where_clause}"

        query += f'\nORDER BY {primary["alias"]}.{pk_column}'

        if limit:
            query += f"\nLIMIT {limit}"
        if offset:
            query += f"\nOFFSET {offset}"

        return query

    def _build_select_columns(self) -> str:
        """Build the SELECT column list."""
        if not self.selected_columns:
            # Default: select all from primary table
            return f'{self.primary_table["alias"]}.*'

        columns = []
        for col in self.selected_columns:
            col_expr = f'{col["table_alias"]}."{col["column"]}"'
            if col.get("alias"):
                col_expr += f' AS "{col["alias"]}"'
            columns.append(col_expr)

        # Always include primary key for identification
        pk = self.primary_table.get("primary_key", "id")
        pk_expr = f'{self.primary_table["alias"]}.{pk} AS "__primary_key__"'
        if pk_expr not in columns:
            columns.insert(0, pk_expr)

        return ", ".join(columns)

    def _build_join_clauses(self) -> str:
        """Build all JOIN clauses."""
        if not self.joins:
            return ""

        join_strs = []
        for join in self.joins:
            table = join["table"]
            condition = join["condition"]
            join_type = join.get("type", "LEFT")

            schema_prefix = f'"{table.get("schema", "public")}".' if table.get("schema") else ""

            join_str = f'{join_type} JOIN {schema_prefix}"{table["name"]}" AS {table["alias"]}'
            join_str += f' ON {condition["left_table_alias"]}."{condition["left_column"]}"'
            join_str += f' = {condition["right_table_alias"]}."{condition["right_column"]}"'

            join_strs.append(join_str)

        return "\n".join(join_strs)

    def _build_where_clause(
        self,
        where_conditions: Optional[Dict[str, Any]],
        primary_key_values: Optional[List[Any]]
    ) -> str:
        """Build WHERE clause from conditions."""
        conditions = []

        # Add primary key IN clause for bulk fetch
        if primary_key_values:
            pk = self.primary_table.get("primary_key", "id")
            pk_list = ", ".join(
                f"'{v}'" if isinstance(v, str) else str(v)
                for v in primary_key_values
            )
            conditions.append(f'{self.primary_table["alias"]}.{pk} IN ({pk_list})')

        # Add additional conditions
        if where_conditions:
            for col, value in where_conditions.items():
                if "." in col:
                    # Column already has table alias
                    col_expr = col
                else:
                    # Assume primary table
                    col_expr = f'{self.primary_table["alias"]}.{col}'

                if value is None:
                    conditions.append(f'{col_expr} IS NULL')
                elif isinstance(value, (list, tuple)):
                    val_list = ", ".join(
                        f"'{v}'" if isinstance(v, str) else str(v)
                        for v in value
                    )
                    conditions.append(f'{col_expr} IN ({val_list})')
                elif isinstance(value, str):
                    conditions.append(f"{col_expr} = '{value}'")
                else:
                    conditions.append(f'{col_expr} = {value}')

        return " AND ".join(conditions) if conditions else ""
```

### 2. Updated Letter Service

```python
# backend/app/services/letter_service.py (additions)

from app.services.query_builder import QueryBuilder

class LetterService:
    # ... existing code ...

    async def _fetch_multi_table_data(
        self,
        template: LetterTemplate,
        primary_key_values: Optional[List[Any]] = None,
        where_conditions: Optional[Dict[str, Any]] = None
    ) -> List[Dict[str, Any]]:
        """
        Fetch data from multiple tables using configured JOINs.

        Args:
            template: The letter template with data_source_config
            primary_key_values: Specific primary keys to fetch (for bulk)
            where_conditions: Additional filter conditions

        Returns:
            List of dictionaries with column data
        """
        config = template.data_source_config
        if not config or not config.get('primary_table'):
            # Fall back to legacy single-table fetch
            return await self._fetch_employee_data(template, primary_key_values)

        database_id = config.get('database_id') or template.database_id
        if not database_id:
            raise ValueError("No database configured for template")

        # Build the query
        query_builder = QueryBuilder(config)
        query = query_builder.build_select_query(
            where_conditions=where_conditions,
            primary_key_values=primary_key_values
        )

        # Execute via Metabase
        result = await self._execute_metabase_query(database_id, query)

        return result

    async def _execute_metabase_query(
        self,
        database_id: int,
        query: str
    ) -> List[Dict[str, Any]]:
        """Execute a native SQL query via Metabase API."""
        from app.core.config import settings
        import httpx

        metabase_url = settings.METABASE_URL
        session_token = settings.METABASE_SESSION_TOKEN

        async with httpx.AsyncClient() as client:
            # Execute native query
            response = await client.post(
                f"{metabase_url}/api/dataset",
                headers={"X-Metabase-Session": session_token},
                json={
                    "database": database_id,
                    "type": "native",
                    "native": {
                        "query": query
                    }
                },
                timeout=60.0
            )

            if response.status_code != 202 and response.status_code != 200:
                raise Exception(f"Metabase query failed: {response.text}")

            data = response.json()

            # Convert to list of dicts
            columns = [col["name"] for col in data.get("data", {}).get("cols", [])]
            rows = data.get("data", {}).get("rows", [])

            return [dict(zip(columns, row)) for row in rows]

    async def generate_letters_bulk(
        self,
        template_id: int,
        where_conditions: Optional[Dict[str, Any]] = None,
        manual_values: Dict[str, Any] = None,
        per_record_values: Dict[str, Dict[str, Any]] = None,
        batch_size: int = 100
    ) -> str:
        """
        Generate letters in bulk with efficient batched queries.

        Args:
            template_id: Template to use
            where_conditions: Filter for which records to generate
            manual_values: Global manual placeholder values
            per_record_values: Per-record manual values {pk: {field: value}}
            batch_size: Records per batch for memory efficiency

        Returns:
            Job ID for tracking/downloading
        """
        template = await self.get_template(template_id)
        if not template:
            raise ValueError("Template not found")

        config = template.data_source_config or {}
        query_builder = QueryBuilder(config)

        # Get total count
        count_query = query_builder.build_count_query(where_conditions)
        count_result = await self._execute_metabase_query(
            config.get('database_id', template.database_id),
            count_query
        )
        total_count = count_result[0].get('count', 0) if count_result else 0

        if total_count == 0:
            raise ValueError("No records found matching the criteria")

        # Generate job ID
        job_id = str(uuid.uuid4())
        generated_pdfs = []

        # Process in batches
        offset = 0
        while offset < total_count:
            # Get primary keys for this batch
            pk_query = query_builder.build_primary_keys_query(
                where_conditions=where_conditions,
                limit=batch_size,
                offset=offset
            )
            pk_result = await self._execute_metabase_query(
                config.get('database_id', template.database_id),
                pk_query
            )
            primary_keys = [row.get('__primary_key__') or list(row.values())[0] for row in pk_result]

            if not primary_keys:
                break

            # Fetch full data for this batch
            batch_data = await self._fetch_multi_table_data(
                template,
                primary_key_values=primary_keys
            )

            # Generate PDF for each record
            for record in batch_data:
                pk = record.get('__primary_key__')

                # Merge manual values
                all_values = {**(manual_values or {})}
                if per_record_values and pk in per_record_values:
                    all_values.update(per_record_values[pk])

                # Generate PDF
                pdf_bytes = await self._generate_single_letter_pdf(
                    template,
                    record,
                    all_values
                )

                # Create filename from primary key or name field
                filename = self._generate_filename(record, pk)
                generated_pdfs.append((filename, pdf_bytes))

            offset += batch_size

        # Create ZIP file
        zip_bytes = self._create_zip(generated_pdfs)

        # Store for download
        await self._store_generated_file(job_id, zip_bytes, f"letters_{job_id}.zip")

        return job_id

    def _generate_filename(self, record: Dict[str, Any], pk: Any) -> str:
        """Generate a meaningful filename for the PDF."""
        # Try common name fields
        name_fields = ['name', 'employee_name', 'full_name', 'emp_name']
        for field in name_fields:
            if field in record and record[field]:
                safe_name = "".join(c if c.isalnum() or c in ' -_' else '' for c in str(record[field]))
                return f"{safe_name}_{pk}.pdf"

        return f"letter_{pk}.pdf"

    async def _generate_single_letter_pdf(
        self,
        template: LetterTemplate,
        data: Dict[str, Any],
        manual_values: Dict[str, Any]
    ) -> bytes:
        """Generate a single letter PDF with data."""
        # Replace placeholders in content
        content = template.content

        # Replace database placeholders
        for placeholder in template.placeholders or []:
            if placeholder.get('type') == 'database':
                col_alias = placeholder.get('alias') or placeholder.get('column')
                value = data.get(col_alias, '')
                content = self._replace_placeholder(content, placeholder['name'], str(value))

        # Replace manual placeholders
        for placeholder in template.placeholders or []:
            if placeholder.get('type') == 'manual':
                value = manual_values.get(placeholder['name'], '')
                content = self._replace_placeholder(content, placeholder['name'], str(value))

        # Convert HTML to PDF
        return await self._generate_pdf(content, template.style, template.page_settings, template.header_footer)
```

### 3. Updated Schemas

```python
# backend/app/schemas/letter_template.py (additions)

from pydantic import BaseModel
from typing import List, Dict, Any, Optional

class TableConfig(BaseModel):
    id: int
    name: str
    schema_name: Optional[str] = "public"
    alias: str
    primary_key: Optional[str] = "id"

class JoinCondition(BaseModel):
    left_column: str
    left_table_alias: str
    right_column: str
    right_table_alias: str

class JoinConfig(BaseModel):
    table: TableConfig
    type: str = "LEFT"  # LEFT, INNER, RIGHT
    condition: JoinCondition

class ColumnSelection(BaseModel):
    table_alias: str
    column: str
    alias: Optional[str] = None

class DataSourceConfig(BaseModel):
    database_id: int
    primary_table: TableConfig
    joins: List[JoinConfig] = []
    selected_columns: List[ColumnSelection] = []

class PlaceholderConfig(BaseModel):
    name: str
    type: str  # "database" or "manual"
    table_alias: Optional[str] = None
    column: Optional[str] = None
    scope: Optional[str] = None  # "global" or "per_employee" for manual
    display_name: Optional[str] = None

class LetterTemplateCreate(BaseModel):
    name: str
    description: Optional[str] = None
    content: str
    style: Optional[Dict[str, Any]] = {}
    data_source_config: Optional[DataSourceConfig] = None
    placeholders: Optional[List[PlaceholderConfig]] = []
    page_settings: Optional[Dict[str, Any]] = {}
    header_footer: Optional[Dict[str, Any]] = {}

class LetterBulkGenerateRequest(BaseModel):
    template_id: int
    where_conditions: Optional[Dict[str, Any]] = None
    manual_values: Optional[Dict[str, Any]] = {}
    per_record_values: Optional[Dict[str, Dict[str, Any]]] = {}
```

---

## Frontend Implementation

### 1. Data Source Configuration Component

```tsx
// frontend/src/components/LetterBuilder/DataSourceConfig.tsx

import React, { useState, useEffect } from 'react';
import { Database, Table2, Link, Plus, Trash2, ChevronDown } from 'lucide-react';

interface TableConfig {
  id: number;
  name: string;
  schema?: string;
  alias: string;
  primary_key?: string;
}

interface JoinConfig {
  table: TableConfig;
  type: 'LEFT' | 'INNER' | 'RIGHT';
  condition: {
    left_column: string;
    left_table_alias: string;
    right_column: string;
    right_table_alias: string;
  };
}

interface DataSourceConfigProps {
  databaseId: number | null;
  config: {
    primary_table?: TableConfig;
    joins?: JoinConfig[];
  };
  availableTables: Array<{ id: number; name: string; schema: string }>;
  onConfigChange: (config: any) => void;
  onColumnsUpdate: (columns: any[]) => void;
}

export const DataSourceConfig: React.FC<DataSourceConfigProps> = ({
  databaseId,
  config,
  availableTables,
  onConfigChange,
  onColumnsUpdate,
}) => {
  const [primaryTable, setPrimaryTable] = useState<TableConfig | null>(config.primary_table || null);
  const [joins, setJoins] = useState<JoinConfig[]>(config.joins || []);
  const [tableColumns, setTableColumns] = useState<Record<string, any[]>>({});
  const [isAddingJoin, setIsAddingJoin] = useState(false);

  // Fetch columns when tables are selected
  useEffect(() => {
    const fetchColumns = async () => {
      const allTables = [primaryTable, ...joins.map(j => j.table)].filter(Boolean);
      const columnsMap: Record<string, any[]> = {};

      for (const table of allTables) {
        if (table && !tableColumns[table.alias]) {
          const response = await fetch(
            `/api/v1/letters/databases/${databaseId}/tables/${table.id}/columns`
          );
          const data = await response.json();
          columnsMap[table.alias] = data.columns;
        }
      }

      setTableColumns(prev => ({ ...prev, ...columnsMap }));

      // Update parent with all available columns
      const allColumns = Object.entries({ ...tableColumns, ...columnsMap }).flatMap(
        ([alias, cols]) => cols.map(col => ({ ...col, table_alias: alias }))
      );
      onColumnsUpdate(allColumns);
    };

    if (databaseId) {
      fetchColumns();
    }
  }, [databaseId, primaryTable, joins]);

  const handlePrimaryTableSelect = (tableId: number) => {
    const table = availableTables.find(t => t.id === tableId);
    if (table) {
      const newPrimary: TableConfig = {
        id: table.id,
        name: table.name,
        schema: table.schema,
        alias: table.name.substring(0, 3).toLowerCase(),
        primary_key: 'id'
      };
      setPrimaryTable(newPrimary);
      onConfigChange({ ...config, primary_table: newPrimary, database_id: databaseId });
    }
  };

  const handleAddJoin = (join: JoinConfig) => {
    const newJoins = [...joins, join];
    setJoins(newJoins);
    onConfigChange({ ...config, joins: newJoins });
    setIsAddingJoin(false);
  };

  const handleRemoveJoin = (index: number) => {
    const newJoins = joins.filter((_, i) => i !== index);
    setJoins(newJoins);
    onConfigChange({ ...config, joins: newJoins });
  };

  return (
    <div className="space-y-4 p-4 bg-gray-50 rounded-lg">
      <h3 className="font-medium flex items-center gap-2">
        <Database className="w-4 h-4" />
        Data Source Configuration
      </h3>

      {/* Primary Table Selection */}
      <div className="space-y-2">
        <label className="text-sm font-medium">Primary Table (Base for Iteration)</label>
        <select
          value={primaryTable?.id || ''}
          onChange={(e) => handlePrimaryTableSelect(Number(e.target.value))}
          className="w-full border rounded-md p-2"
        >
          <option value="">Select primary table...</option>
          {availableTables.map(table => (
            <option key={table.id} value={table.id}>
              {table.schema}.{table.name}
            </option>
          ))}
        </select>

        {primaryTable && (
          <div className="flex gap-2 items-center text-sm">
            <label>Alias:</label>
            <input
              type="text"
              value={primaryTable.alias}
              onChange={(e) => {
                const updated = { ...primaryTable, alias: e.target.value };
                setPrimaryTable(updated);
                onConfigChange({ ...config, primary_table: updated });
              }}
              className="border rounded px-2 py-1 w-20"
            />
            <label>Primary Key:</label>
            <select
              value={primaryTable.primary_key || 'id'}
              onChange={(e) => {
                const updated = { ...primaryTable, primary_key: e.target.value };
                setPrimaryTable(updated);
                onConfigChange({ ...config, primary_table: updated });
              }}
              className="border rounded px-2 py-1"
            >
              {(tableColumns[primaryTable.alias] || []).map(col => (
                <option key={col.name} value={col.name}>{col.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Joins */}
      {primaryTable && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium flex items-center gap-1">
              <Link className="w-4 h-4" />
              Related Tables (JOINs)
            </label>
            <button
              onClick={() => setIsAddingJoin(true)}
              className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              Add Join
            </button>
          </div>

          {/* Existing Joins */}
          {joins.map((join, index) => (
            <JoinRow
              key={index}
              join={join}
              allTables={[primaryTable, ...joins.slice(0, index).map(j => j.table)]}
              tableColumns={tableColumns}
              onRemove={() => handleRemoveJoin(index)}
            />
          ))}

          {/* Add Join Form */}
          {isAddingJoin && (
            <AddJoinForm
              availableTables={availableTables.filter(t =>
                t.id !== primaryTable.id && !joins.some(j => j.table.id === t.id)
              )}
              existingTables={[primaryTable, ...joins.map(j => j.table)]}
              tableColumns={tableColumns}
              onAdd={handleAddJoin}
              onCancel={() => setIsAddingJoin(false)}
            />
          )}
        </div>
      )}
    </div>
  );
};

// Sub-components for JoinRow and AddJoinForm would follow similar patterns
```

### 2. Updated Letter Builder Page

```tsx
// frontend/src/pages/LetterBuilder.tsx (key additions)

// Add to state
const [dataSourceConfig, setDataSourceConfig] = useState<DataSourceConfig | null>(null);
const [allColumns, setAllColumns] = useState<ColumnWithTable[]>([]);

// Update placeholder dropdown to show table aliases
const PlaceholderDropdown = ({ columns, onSelect }: PlaceholderDropdownProps) => {
  // Group columns by table
  const groupedColumns = useMemo(() => {
    const groups: Record<string, typeof columns> = {};
    columns.forEach(col => {
      const key = col.table_alias || 'default';
      if (!groups[key]) groups[key] = [];
      groups[key].push(col);
    });
    return groups;
  }, [columns]);

  return (
    <div className="absolute z-50 bg-white border rounded-lg shadow-lg max-h-64 overflow-y-auto w-72">
      {Object.entries(groupedColumns).map(([tableAlias, cols]) => (
        <div key={tableAlias}>
          <div className="px-3 py-1.5 bg-gray-100 text-xs font-medium text-gray-600 sticky top-0">
            {tableAlias}
          </div>
          {cols.map(col => (
            <button
              key={`${tableAlias}.${col.name}`}
              onClick={() => onSelect({
                name: col.alias || col.name,
                table_alias: tableAlias,
                column: col.name,
                type: 'database'
              })}
              className="w-full px-3 py-2 text-left hover:bg-blue-50 flex items-center gap-2"
            >
              <span className="font-mono text-sm">{col.name}</span>
              <span className="text-xs text-gray-400">{col.base_type}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
};
```

### 3. Bulk Generation UI

```tsx
// frontend/src/pages/LetterGenerate.tsx (bulk generation additions)

interface BulkGenerationFormProps {
  template: LetterTemplate;
  onGenerate: (options: BulkOptions) => void;
}

const BulkGenerationForm: React.FC<BulkGenerationFormProps> = ({ template, onGenerate }) => {
  const [filterMode, setFilterMode] = useState<'all' | 'filter' | 'ids'>('all');
  const [filters, setFilters] = useState<Record<string, any>>({});
  const [specificIds, setSpecificIds] = useState<string>('');
  const [manualValues, setManualValues] = useState<Record<string, string>>({});
  const [previewCount, setPreviewCount] = useState<number | null>(null);

  // Get count preview when filters change
  useEffect(() => {
    const fetchCount = async () => {
      const response = await letterService.previewBulkCount(template.id, {
        filterMode,
        filters: filterMode === 'filter' ? filters : undefined,
        ids: filterMode === 'ids' ? specificIds.split(',').map(s => s.trim()) : undefined
      });
      setPreviewCount(response.count);
    };
    fetchCount();
  }, [filterMode, filters, specificIds]);

  const globalManualPlaceholders = template.placeholders?.filter(
    p => p.type === 'manual' && p.scope === 'global'
  ) || [];

  return (
    <div className="space-y-6">
      {/* Filter Mode Selection */}
      <div className="space-y-3">
        <label className="font-medium">Select Records</label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={filterMode === 'all'}
              onChange={() => setFilterMode('all')}
            />
            All Records
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={filterMode === 'filter'}
              onChange={() => setFilterMode('filter')}
            />
            Filter by Conditions
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              checked={filterMode === 'ids'}
              onChange={() => setFilterMode('ids')}
            />
            Specific IDs
          </label>
        </div>
      </div>

      {/* Filter Conditions */}
      {filterMode === 'filter' && (
        <FilterBuilder
          columns={template.data_source_config?.selected_columns || []}
          filters={filters}
          onChange={setFilters}
        />
      )}

      {/* Specific IDs */}
      {filterMode === 'ids' && (
        <div>
          <label className="text-sm font-medium">Enter IDs (comma-separated)</label>
          <textarea
            value={specificIds}
            onChange={(e) => setSpecificIds(e.target.value)}
            placeholder="1, 2, 3, 4..."
            className="w-full border rounded-md p-2 mt-1"
            rows={3}
          />
        </div>
      )}

      {/* Preview Count */}
      {previewCount !== null && (
        <div className="bg-blue-50 p-3 rounded-md">
          <span className="font-medium">{previewCount}</span> letters will be generated
        </div>
      )}

      {/* Global Manual Values */}
      {globalManualPlaceholders.length > 0 && (
        <div className="space-y-3">
          <label className="font-medium">Global Values (same for all letters)</label>
          {globalManualPlaceholders.map(placeholder => (
            <div key={placeholder.name}>
              <label className="text-sm">{placeholder.display_name || placeholder.name}</label>
              <input
                type="text"
                value={manualValues[placeholder.name] || ''}
                onChange={(e) => setManualValues(prev => ({
                  ...prev,
                  [placeholder.name]: e.target.value
                }))}
                className="w-full border rounded-md p-2 mt-1"
              />
            </div>
          ))}
        </div>
      )}

      {/* Generate Button */}
      <button
        onClick={() => onGenerate({
          filterMode,
          filters,
          ids: filterMode === 'ids' ? specificIds.split(',').map(s => s.trim()) : undefined,
          manualValues
        })}
        className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700"
      >
        Generate {previewCount} Letters
      </button>
    </div>
  );
};
```

---

## Data Flow Diagrams

### Single Letter Generation

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   User selects  │────▶│  Build JOIN      │────▶│  Execute via    │
│   record ID     │     │  query with      │     │  Metabase API   │
│                 │     │  WHERE id = X    │     │                 │
└─────────────────┘     └──────────────────┘     └────────┬────────┘
                                                          │
                                                          ▼
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   Download      │◀────│  Generate PDF    │◀────│  Replace        │
│   PDF           │     │  with ReportLab  │     │  placeholders   │
│                 │     │                  │     │  with data      │
└─────────────────┘     └──────────────────┘     └─────────────────┘
```

### Bulk Letter Generation

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   User sets     │────▶│  Build COUNT     │────▶│  Show preview   │
│   filters       │     │  query           │     │  count          │
└─────────────────┘     └──────────────────┘     └─────────────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BATCH PROCESSING LOOP                         │
│  ┌─────────────┐   ┌─────────────┐   ┌─────────────┐            │
│  │ Fetch batch │──▶│ Generate    │──▶│ Add to ZIP  │──▶ Next    │
│  │ of records  │   │ PDFs        │   │ file        │   batch    │
│  └─────────────┘   └─────────────┘   └─────────────┘            │
└─────────────────────────────────────────────────────────────────┘
         │
         ▼
┌─────────────────┐     ┌──────────────────┐
│   Store ZIP     │────▶│  Return job ID   │
│   for download  │     │  for tracking    │
└─────────────────┘     └──────────────────┘
```

---

## API Endpoints Summary

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/letters/templates` | GET | List templates |
| `/letters/templates` | POST | Create template with data_source_config |
| `/letters/templates/{id}` | PUT | Update template |
| `/letters/templates/{id}/preview-count` | POST | Get count of records for bulk |
| `/letters/generate` | POST | Generate single or bulk letters |
| `/letters/generate/{job_id}/download` | GET | Download generated PDF/ZIP |

---

## Performance Considerations

### Batch Processing
- Process in batches of 100 records to limit memory usage
- Use streaming for large ZIP files
- Store generated files temporarily with expiration

### Query Optimization
- Use `LIMIT` and `OFFSET` for pagination
- Only select needed columns
- Use indexed columns for JOINs and WHERE

### Caching
- Cache table/column metadata
- Cache Metabase session tokens
- Consider caching generated PDFs for re-download

---

## Error Handling

1. **Invalid JOIN configuration**: Validate that all referenced tables/columns exist
2. **Query timeout**: Set reasonable timeouts, show progress for bulk
3. **Missing placeholders**: Warn user if data columns are null
4. **Large result sets**: Warn when generating 1000+ letters

---

## Implementation Priority

1. **Phase 1**: Database schema migration, QueryBuilder class
2. **Phase 2**: Backend service updates for multi-table fetch
3. **Phase 3**: Frontend DataSourceConfig component
4. **Phase 4**: Bulk generation with batching
5. **Phase 5**: Progress tracking and error handling

---

## Testing Checklist

- [ ] Single table selection works (backward compatible)
- [ ] Multiple table JOINs produce correct SQL
- [ ] Placeholder dropdown shows columns from all tables
- [ ] Single letter generation with multi-table data
- [ ] Bulk generation with 10 records
- [ ] Bulk generation with 1000+ records (batching)
- [ ] ZIP download with correct filenames
- [ ] Error handling for invalid configurations
