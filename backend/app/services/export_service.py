"""
Direct Database Export Service

Exports query results directly from the database, bypassing Metabase's row limits.
Supports Excel and CSV exports with unlimited rows.

Features:
- Direct database connection (PostgreSQL, MySQL)
- Streaming for large datasets
- MBQL to SQL conversion
- Excel and CSV export

Configuration (in .env):
- Set DIRECT_DB_{database_id} for each Metabase database ID
- Example: DIRECT_DB_2=postgresql://user:pass@host:port/dbname
- Or use DIRECT_DB_CONNECTIONS as JSON: {"2": "postgresql://..."}
"""

import io
import os
import json
import csv
import logging
from typing import Dict, Any, Optional, List, AsyncGenerator
from datetime import datetime
import asyncio
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

# Setup logger
logger = logging.getLogger(__name__)
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from openpyxl import Workbook
from openpyxl.utils.dataframe import dataframe_to_rows

from app.services.metabase import MetabaseService
from app.services.mbql_to_sql import mbql_to_sql, MBQLToSQLConverter


class ExportService:
    """
    Service for exporting query results directly from databases.
    Bypasses Metabase row limits by connecting directly to the source database.
    """

    # Database engines for connection pooling
    _engines: Dict[int, Engine] = {}
    _executor = ThreadPoolExecutor(max_workers=4)

    def __init__(self):
        self.metabase_service = MetabaseService()

    def _get_connection_from_env(self, database_id: int) -> Optional[str]:
        """
        Get database connection string from environment variables.

        Checks in order:
        1. DIRECT_DB_{database_id} (e.g., DIRECT_DB_2)
        2. DIRECT_DB_CONNECTIONS JSON dict
        """
        # Method 1: Check DIRECT_DB_{id} variable
        env_key = f"DIRECT_DB_{database_id}"
        conn_string = os.environ.get(env_key)
        if conn_string:
            logger.info(f"[DIRECT_DB] ✅ Found connection config: {env_key}")
            return conn_string

        # Method 2: Check DIRECT_DB_CONNECTIONS JSON
        connections_json = os.environ.get("DIRECT_DB_CONNECTIONS")
        if connections_json:
            try:
                connections = json.loads(connections_json)
                if str(database_id) in connections:
                    logger.info(f"[DIRECT_DB] ✅ Found connection in DIRECT_DB_CONNECTIONS[{database_id}]")
                    return connections[str(database_id)]
            except json.JSONDecodeError:
                logger.warning(f"[DIRECT_DB] ⚠️ DIRECT_DB_CONNECTIONS is not valid JSON")

        logger.warning(f"[DIRECT_DB] ❌ No connection configured for database_id={database_id}")
        return None

    async def get_database_connection_string(self, database_id: int) -> str:
        """
        Get database connection string.

        Priority:
        1. Environment variables (DIRECT_DB_{id} or DIRECT_DB_CONNECTIONS)
        2. Metabase API (may not work if password is encrypted)

        Args:
            database_id: Metabase database ID

        Returns:
            SQLAlchemy connection string
        """
        # First, check environment variables
        env_conn = self._get_connection_from_env(database_id)
        if env_conn:
            return env_conn

        # Fallback: Get database details from Metabase
        # Note: This may fail if Metabase doesn't expose passwords
        print(f"Warning: No DIRECT_DB_{database_id} env var found, trying Metabase API")
        db_info = await self.metabase_service.get_database(database_id)

        engine = db_info.get("engine", "").lower()
        details = db_info.get("details", {})

        # Build connection string based on engine type
        if engine in ["postgres", "postgresql"]:
            host = details.get("host", "localhost")
            port = details.get("port", 5432)
            dbname = details.get("dbname", details.get("db", ""))
            user = details.get("user", "")
            password = details.get("password", "")

            return f"postgresql://{user}:{password}@{host}:{port}/{dbname}"

        elif engine == "mysql":
            host = details.get("host", "localhost")
            port = details.get("port", 3306)
            dbname = details.get("dbname", details.get("db", ""))
            user = details.get("user", "")
            password = details.get("password", "")

            return f"mysql+pymysql://{user}:{password}@{host}:{port}/{dbname}"

        elif engine == "sqlserver":
            host = details.get("host", "localhost")
            port = details.get("port", 1433)
            dbname = details.get("dbname", details.get("db", ""))
            user = details.get("user", "")
            password = details.get("password", "")

            return f"mssql+pyodbc://{user}:{password}@{host}:{port}/{dbname}?driver=ODBC+Driver+17+for+SQL+Server"

        else:
            raise ValueError(f"Unsupported database engine: {engine}")

    def _get_engine(self, connection_string: str, database_id: int) -> Engine:
        """Get or create SQLAlchemy engine for a database."""
        if database_id not in self._engines:
            self._engines[database_id] = create_engine(
                connection_string,
                pool_size=2,
                max_overflow=4,
                pool_timeout=30,
                pool_recycle=1800,
            )
        return self._engines[database_id]

    async def get_table_metadata(self, database_id: int) -> Dict[int, Dict[str, Any]]:
        """
        Get table metadata from Metabase for field name resolution.

        Returns:
            Dict mapping table_id to table info
        """
        metadata = await self.metabase_service.get_database_metadata(database_id)
        tables = metadata.get("tables", [])

        table_metadata = {}
        for table in tables:
            table_id = table.get("id")
            table_metadata[table_id] = {
                "name": table.get("name"),
                "schema": table.get("schema"),
                "display_name": table.get("display_name"),
                "fields": table.get("fields", []),
            }

        return table_metadata

    async def mbql_to_sql_with_metadata(
        self,
        mbql_query: Dict[str, Any],
        database_id: int,
        include_limit: bool = False
    ) -> str:
        """
        Convert MBQL to SQL with proper field name resolution.

        Args:
            mbql_query: MBQL query object
            database_id: Metabase database ID
            include_limit: Whether to include LIMIT clause

        Returns:
            SQL query string
        """
        # Get table metadata for field resolution
        table_metadata = await self.get_table_metadata(database_id)

        # Convert MBQL to SQL
        converter = MBQLToSQLConverter(table_metadata)

        # Handle the query structure
        if "query" in mbql_query:
            query_part = mbql_query["query"]
        else:
            query_part = mbql_query

        return converter.convert(query_part, include_limit)

    def _execute_query_sync(
        self,
        engine: Engine,
        sql: str,
        chunksize: int = 10000
    ) -> pd.DataFrame:
        """
        Execute SQL query synchronously and return DataFrame.
        For small/medium datasets.
        """
        # Option 2: Use SQLAlchemy execute directly, bypass pandas SQL execution
        # This is more compatible with pandas 3.0+ / SQLAlchemy 2.0
        with engine.connect() as conn:
            result = conn.execute(text(sql))
            rows = result.fetchall()
            columns = list(result.keys())
            return pd.DataFrame(rows, columns=columns)

    def _execute_query_chunks_sync(
        self,
        engine: Engine,
        sql: str,
        chunksize: int = 10000
    ):
        """
        Execute SQL query and yield chunks.
        For large datasets.
        """
        with engine.connect() as conn:
            for chunk in pd.read_sql(text(sql), conn, chunksize=chunksize):
                yield chunk

    async def export_to_dataframe(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
    ) -> pd.DataFrame:
        """
        Export query results to a pandas DataFrame.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)

        Returns:
            pandas DataFrame with query results
        """
        # Get SQL query
        if native_query:
            sql = native_query
            logger.info(f"[DIRECT_DB] Using native SQL query")
        elif mbql_query:
            sql = await self.mbql_to_sql_with_metadata(mbql_query, database_id)
            logger.info(f"[DIRECT_DB] Converted MBQL to SQL")
        else:
            raise ValueError("Either mbql_query or native_query must be provided")

        logger.info(f"[DIRECT_DB] SQL Query: {sql[:200]}..." if len(sql) > 200 else f"[DIRECT_DB] SQL Query: {sql}")

        # Get connection
        connection_string = await self.get_database_connection_string(database_id)
        # Log connection string without password
        safe_conn = connection_string.split('@')[1] if '@' in connection_string else connection_string
        logger.info(f"[DIRECT_DB] Connecting to: ...@{safe_conn}")

        engine = self._get_engine(connection_string, database_id)

        # Execute in thread pool
        logger.info(f"[DIRECT_DB] Executing query...")
        loop = asyncio.get_event_loop()
        df = await loop.run_in_executor(
            self._executor,
            self._execute_query_sync,
            engine,
            sql
        )
        logger.info(f"[DIRECT_DB] Query returned {len(df)} rows")

        return df

    async def export_to_excel(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
        filename: str = "export.xlsx",
        sheet_name: str = "Data",
        column_labels: Optional[Dict[str, str]] = None,
    ) -> io.BytesIO:
        """
        Export query results to Excel file.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)
            filename: Output filename (for headers)
            sheet_name: Excel sheet name
            column_labels: Optional dict to rename columns

        Returns:
            BytesIO containing Excel file
        """
        # Get data
        df = await self.export_to_dataframe(
            database_id=database_id,
            mbql_query=mbql_query,
            native_query=native_query,
        )

        # Apply column labels
        if column_labels:
            df = df.rename(columns=column_labels)

        # Create Excel file
        output = io.BytesIO()
        with pd.ExcelWriter(output, engine='openpyxl') as writer:
            df.to_excel(writer, sheet_name=sheet_name, index=False)

        output.seek(0)
        return output

    async def export_to_excel_streaming(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
        sheet_name: str = "Data",
        column_labels: Optional[Dict[str, str]] = None,
        chunksize: int = 10000,
    ) -> io.BytesIO:
        """
        Export large query results to Excel with streaming.
        More memory efficient for very large datasets.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)
            sheet_name: Excel sheet name
            column_labels: Optional dict to rename columns
            chunksize: Number of rows per chunk

        Returns:
            BytesIO containing Excel file
        """
        # Get SQL query
        if native_query:
            sql = native_query
        elif mbql_query:
            sql = await self.mbql_to_sql_with_metadata(mbql_query, database_id)
        else:
            raise ValueError("Either mbql_query or native_query must be provided")

        # Get connection
        connection_string = await self.get_database_connection_string(database_id)
        engine = self._get_engine(connection_string, database_id)

        # Create workbook
        wb = Workbook(write_only=True)
        ws = wb.create_sheet(title=sheet_name)

        header_written = False
        row_count = 0

        # Process in chunks
        def process_chunks():
            nonlocal header_written, row_count

            with engine.connect() as conn:
                for chunk in pd.read_sql(text(sql), conn, chunksize=chunksize):
                    # Apply column labels
                    if column_labels:
                        chunk = chunk.rename(columns=column_labels)

                    # Write header on first chunk
                    if not header_written:
                        ws.append(list(chunk.columns))
                        header_written = True

                    # Write data rows
                    for row in chunk.itertuples(index=False, name=None):
                        ws.append(list(row))
                        row_count += 1

            return row_count

        # Execute in thread pool
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(self._executor, process_chunks)

        # Save to BytesIO
        output = io.BytesIO()
        wb.save(output)
        output.seek(0)

        return output

    async def export_to_csv(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
        column_labels: Optional[Dict[str, str]] = None,
        delimiter: str = ",",
    ) -> io.StringIO:
        """
        Export query results to CSV.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)
            column_labels: Optional dict to rename columns
            delimiter: CSV delimiter

        Returns:
            StringIO containing CSV data
        """
        # Get data
        df = await self.export_to_dataframe(
            database_id=database_id,
            mbql_query=mbql_query,
            native_query=native_query,
        )

        # Apply column labels
        if column_labels:
            df = df.rename(columns=column_labels)

        # Create CSV
        output = io.StringIO()
        df.to_csv(output, index=False, sep=delimiter)
        output.seek(0)

        return output

    async def export_to_csv_streaming(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
        column_labels: Optional[Dict[str, str]] = None,
        delimiter: str = ",",
        chunksize: int = 10000,
    ) -> io.BytesIO:
        """
        Export large query results to CSV with streaming.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)
            column_labels: Optional dict to rename columns
            delimiter: CSV delimiter
            chunksize: Number of rows per chunk

        Returns:
            BytesIO containing CSV data (UTF-8 encoded)
        """
        # Get SQL query
        if native_query:
            sql = native_query
        elif mbql_query:
            sql = await self.mbql_to_sql_with_metadata(mbql_query, database_id)
        else:
            raise ValueError("Either mbql_query or native_query must be provided")

        # Get connection
        connection_string = await self.get_database_connection_string(database_id)
        engine = self._get_engine(connection_string, database_id)

        output = io.BytesIO()
        header_written = False

        def process_chunks():
            nonlocal header_written

            with engine.connect() as conn:
                for chunk in pd.read_sql(text(sql), conn, chunksize=chunksize):
                    # Apply column labels
                    if column_labels:
                        chunk = chunk.rename(columns=column_labels)

                    # Write to CSV
                    csv_string = chunk.to_csv(
                        index=False,
                        sep=delimiter,
                        header=not header_written
                    )
                    output.write(csv_string.encode('utf-8'))
                    header_written = True

        # Execute in thread pool
        loop = asyncio.get_event_loop()
        await loop.run_in_executor(self._executor, process_chunks)

        output.seek(0)
        return output

    async def get_row_count(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
    ) -> int:
        """
        Get the row count for a query without fetching all data.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)

        Returns:
            Number of rows
        """
        # Get SQL query
        if native_query:
            sql = native_query
        elif mbql_query:
            sql = await self.mbql_to_sql_with_metadata(mbql_query, database_id)
        else:
            raise ValueError("Either mbql_query or native_query must be provided")

        # Wrap in COUNT query
        count_sql = f"SELECT COUNT(*) as cnt FROM ({sql}) as subquery"

        # Get connection
        connection_string = await self.get_database_connection_string(database_id)
        engine = self._get_engine(connection_string, database_id)

        def execute_count():
            with engine.connect() as conn:
                result = conn.execute(text(count_sql))
                return result.scalar()

        loop = asyncio.get_event_loop()
        count = await loop.run_in_executor(self._executor, execute_count)

        return count or 0

    async def execute_query_direct(
        self,
        database_id: int,
        mbql_query: Optional[Dict[str, Any]] = None,
        native_query: Optional[str] = None,
    ) -> Optional[List[Dict[str, Any]]]:
        """
        Execute query directly against the database and return results as list of dicts.
        Used by VisualizationService for exports to bypass Metabase's 2000 row limit.

        Args:
            database_id: Metabase database ID
            mbql_query: MBQL query (optional)
            native_query: Native SQL query (optional)

        Returns:
            List of row dictionaries, or None if failed
        """
        try:
            # Get data as DataFrame
            df = await self.export_to_dataframe(
                database_id=database_id,
                mbql_query=mbql_query,
                native_query=native_query,
            )

            # Convert DataFrame to list of dicts
            # Use to_dict('records') for efficient conversion
            return df.to_dict('records')

        except Exception as e:
            logger.error(f"[DIRECT_DB] ❌ Error in execute_query_direct: {type(e).__name__}: {e}")
            import traceback
            logger.error(f"[DIRECT_DB] Traceback: {traceback.format_exc()}")
            return None

    @classmethod
    def cleanup(cls):
        """Cleanup database connections."""
        for engine in cls._engines.values():
            engine.dispose()
        cls._engines.clear()
        cls._executor.shutdown(wait=False)


# Singleton instance
export_service = ExportService()
