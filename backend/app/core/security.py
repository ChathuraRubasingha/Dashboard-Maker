import re
from fastapi import HTTPException, status, Security, Header
from fastapi.security import APIKeyHeader
from typing import Optional

from app.core.config import settings
from app.schemas.auth import UserContext

# ============================================================
# MOCK AUTH MODE
# Set to False when Auth Module is ready for production
# ============================================================
MOCK_AUTH_ENABLED = True


# API Key authentication (existing)
api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def verify_api_key(api_key: str = Security(api_key_header)) -> str:
    """Verify the API key from request header."""
    if not api_key:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="API key is required",
            headers={"WWW-Authenticate": "API-Key"},
        )

    if api_key != settings.API_KEY:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid API key",
        )

    return api_key


def validate_org_id(org_id: str) -> bool:
    """
    Validate org_id format to prevent SQL injection.
    Only allows alphanumeric characters and underscores.
    """
    return bool(re.match(r'^[a-zA-Z0-9_]+$', org_id))


async def get_current_user(
    x_org_id: Optional[str] = Header(None, alias="X-Org-Id"),
    authorization: Optional[str] = Header(None),
) -> UserContext:
    """
    Get current authenticated user context.

    MOCK MODE: Uses X-Org-Id header directly (org_id = schema name)
    REAL MODE: Will validate JWT with Auth Module and extract org_id

    No database lookup needed - org_id IS the schema name.
    Schema will be auto-created if it doesn't exist (handled by tenant manager).
    """

    if MOCK_AUTH_ENABLED:
        # ============================================================
        # MOCK MODE: Use X-Org-Id header directly for testing
        # org_id = schema name (direct mapping, no lookup needed)
        # ============================================================
        if not x_org_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="X-Org-Id header is required"
            )

        # Validate org_id format (security: prevent SQL injection)
        if not validate_org_id(x_org_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid organization ID format. Only alphanumeric characters and underscores allowed."
            )

        # Return user context (org_id IS the schema name)
        return UserContext(
            org_id=x_org_id,
            user_id="mock_user_001",
            email="testuser@example.com",
            name="Test User",
            permissions=["read", "write", "admin"],
            role="admin"
        )

    else:
        # ============================================================
        # REAL MODE: Validate JWT with Auth Module
        # Implement this when Auth Module is ready
        # ============================================================
        if not authorization:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authorization header is required",
                headers={"WWW-Authenticate": "Bearer"},
            )

        # TODO: Implement real JWT validation
        # 1. Extract token: token = authorization.replace("Bearer ", "")
        # 2. Decode JWT and extract org_id
        # 3. Optionally validate with Auth Module API
        # 4. Return UserContext with org_id from token

        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Real auth not implemented yet. Set MOCK_AUTH_ENABLED=True"
        )
