"""
Tenant Schema Manager

Handles multi-tenant schema operations:
- Check if schema exists
- Create schema from public template
- Set search_path for tenant isolation
"""
from typing import List
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

# Tables to clone from public schema when creating new tenant
# These are the tables that store tenant-specific data
# ORDER MATTERS: Parent tables must come before child tables (foreign keys)
TENANT_TABLES = [
    # Independent tables first
    "database_connection_metadata",
    "letterheads",
    "custom_placeholders",
    "letter_data_sources",
    # Parent tables
    "dashboards",
    "visualizations",
    "reports",
    "letter_templates",
    "excel_templates",
    # Child tables (with foreign keys to parent tables)
    "dashboard_cards",
    "dashboard_filters",
    "visualization_customizations",
    "excel_template_reports",
    "generated_letters",
]

# Tables that should NOT be cloned (shared across tenants)
SHARED_TABLES = [
    "alembic_version",
]


class TenantManager:
    """
    Manages tenant schema operations.

    Each organization has its own schema in the database.
    org_id = schema_name (direct mapping)
    """

    async def schema_exists(self, session: AsyncSession, schema_name: str) -> bool:
        """Check if a schema exists in the database."""
        result = await session.execute(
            text("""
                SELECT EXISTS(
                    SELECT 1 FROM information_schema.schemata
                    WHERE schema_name = :schema_name
                )
            """),
            {"schema_name": schema_name}
        )
        return result.scalar()

    async def get_public_tables(self, session: AsyncSession) -> List[str]:
        """Get list of tables in public schema."""
        result = await session.execute(
            text("""
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public'
                AND table_type = 'BASE TABLE'
                AND table_name NOT IN :shared_tables
            """),
            {"shared_tables": tuple(SHARED_TABLES)}
        )
        return [row[0] for row in result.fetchall()]

    async def create_schema(self, session: AsyncSession, schema_name: str) -> None:
        """Create a new schema."""
        # Use text() for raw SQL with proper escaping
        await session.execute(
            text(f'CREATE SCHEMA IF NOT EXISTS "{schema_name}"')
        )
        await session.commit()

    async def clone_table_from_public(
        self,
        session: AsyncSession,
        schema_name: str,
        table_name: str
    ) -> None:
        """
        Clone a table structure from public schema to tenant schema.
        Uses CREATE TABLE ... (LIKE ... INCLUDING ALL) to copy structure,
        indexes, and constraints.
        """
        await session.execute(
            text(f'''
                CREATE TABLE IF NOT EXISTS "{schema_name}"."{table_name}"
                (LIKE public."{table_name}" INCLUDING ALL)
            ''')
        )

    async def create_schema_from_template(
        self,
        session: AsyncSession,
        schema_name: str
    ) -> None:
        """
        Create a new tenant schema with all tables cloned from public.
        """
        print(f"[TENANT] Creating schema from template: {schema_name}")

        # 1. Create the schema
        await self.create_schema(session, schema_name)
        print(f"[TENANT] Schema created: {schema_name}")

        # 2. Get tables from public schema (or use predefined list)
        tables_to_clone = TENANT_TABLES

        # 3. Clone each table
        cloned_count = 0
        for table_name in tables_to_clone:
            try:
                await self.clone_table_from_public(session, schema_name, table_name)
                cloned_count += 1
            except Exception as e:
                # Log but continue - table might not exist in public
                print(f"[TENANT] Warning: Could not clone table {table_name} to {schema_name}: {e}")

        print(f"[TENANT] Cloned {cloned_count}/{len(tables_to_clone)} tables to {schema_name}")
        await session.commit()

    async def ensure_schema_exists(
        self,
        session: AsyncSession,
        schema_name: str
    ) -> bool:
        """
        Ensure a tenant schema exists. Creates it if it doesn't.
        Returns True if schema was created, False if it already existed.
        """
        try:
            exists = await self.schema_exists(session, schema_name)
            if exists:
                return False

            # Schema doesn't exist - create it from template
            print(f"[TENANT] Schema {schema_name} does not exist, creating...")
            await self.create_schema_from_template(session, schema_name)
            return True
        except Exception as e:
            print(f"[TENANT] Error in ensure_schema_exists for {schema_name}: {e}")
            import traceback
            traceback.print_exc()
            raise

    async def set_search_path(
        self,
        session: AsyncSession,
        schema_name: str
    ) -> None:
        """
        Set the search_path for the current session to use tenant's schema.
        This makes all unqualified table references go to the tenant's schema.
        """
        await session.execute(
            text(f'SET search_path TO "{schema_name}", public')
        )

    async def list_tenant_schemas(self, session: AsyncSession) -> List[str]:
        """List all tenant schemas (excluding system schemas)."""
        result = await session.execute(
            text("""
                SELECT schema_name
                FROM information_schema.schemata
                WHERE schema_name NOT IN (
                    'public', 'information_schema', 'pg_catalog', 'pg_toast'
                )
                ORDER BY schema_name
            """)
        )
        return [row[0] for row in result.fetchall()]


# Singleton instance
tenant_manager = TenantManager()
