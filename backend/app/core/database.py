from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import declarative_base
from fastapi import Header
from typing import Optional, AsyncGenerator

from app.core.config import settings

# Async engine for FastAPI
async_engine = create_async_engine(
    settings.DATABASE_URL,
    echo=settings.DEBUG,
    future=True,
)

AsyncSessionLocal = async_sessionmaker(
    async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)

Base = declarative_base()


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency for getting async database session.
    Uses public schema (default behavior).
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()


async def get_tenant_db(
    x_org_id: Optional[str] = Header(None, alias="X-Org-Id"),
) -> AsyncGenerator[AsyncSession, None]:
    """
    Dependency for getting tenant-scoped database session.

    1. Reads org_id from X-Org-Id header
    2. Ensures the tenant schema exists (creates if not)
    3. Sets search_path to tenant's schema
    4. Returns session that queries tenant's tables

    Usage in routes:
        @router.get("/")
        async def get_items(db: AsyncSession = Depends(get_tenant_db)):
            # All queries go to tenant's schema automatically
            result = await db.execute(select(Dashboard))
    """
    from app.core.tenant import tenant_manager

    if not x_org_id:
        # Fall back to public schema if no org_id
        print("[TENANT] Warning: No X-Org-Id header, using public schema")
        async with AsyncSessionLocal() as session:
            try:
                yield session
            finally:
                await session.close()
        return

    async with AsyncSessionLocal() as session:
        try:
            # Ensure tenant schema exists (creates from template if needed)
            try:
                created = await tenant_manager.ensure_schema_exists(session, x_org_id)
                if created:
                    print(f"[TENANT] Created new schema for org: {x_org_id}")
            except Exception as e:
                print(f"[TENANT] Error ensuring schema exists for {x_org_id}: {e}")
                # Continue anyway - schema might already exist

            # Set search_path to tenant's schema
            try:
                await tenant_manager.set_search_path(session, x_org_id)
            except Exception as e:
                print(f"[TENANT] Error setting search_path for {x_org_id}: {e}")
                raise

            yield session
        except Exception as e:
            print(f"[TENANT] Error in get_tenant_db for {x_org_id}: {e}")
            raise
        finally:
            await session.close()


async def init_db():
    """Initialize database tables in public schema (template)."""
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
