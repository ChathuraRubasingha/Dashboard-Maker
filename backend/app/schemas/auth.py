from pydantic import BaseModel
from typing import Optional, List


class UserContext(BaseModel):
    """
    User context for multi-tenant operations.

    In schema-based multi-tenancy:
    - org_id IS the schema name (direct mapping)
    - No need for separate schema_name field
    """
    org_id: str  # This is also the schema name

    # Optional fields from JWT token (for future use)
    user_id: Optional[str] = None
    email: Optional[str] = None
    name: Optional[str] = None

    # Additional context from URL params
    submodule_code: Optional[str] = None
    legal_entity_id: Optional[str] = None
    environment: Optional[str] = None

    # Permissions (for future use with real auth)
    permissions: List[str] = []
    role: str = "user"

    @property
    def schema_name(self) -> str:
        """Schema name is the same as org_id"""
        return self.org_id

    @property
    def metabase_schema_name(self) -> str:
        """Metabase schema name is the same as org_id (direct mapping)"""
        return self.org_id
