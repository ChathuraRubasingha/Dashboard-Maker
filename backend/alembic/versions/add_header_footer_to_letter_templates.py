"""Add header_footer column to letter_templates

Revision ID: add_header_footer_001
Revises: add_query_locked_001
Create Date: 2026-01-17

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSON


# revision identifiers, used by Alembic.
revision: str = 'add_header_footer_001'
down_revision: Union[str, None] = 'add_excel_templates_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add header_footer column to letter_templates table
    op.add_column('letter_templates', sa.Column('header_footer', JSON, nullable=True))


def downgrade() -> None:
    op.drop_column('letter_templates', 'header_footer')
