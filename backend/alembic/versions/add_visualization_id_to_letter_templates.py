"""Add visualization_id column to letter_templates

Revision ID: add_viz_to_letters_001
Revises: add_header_footer_001
Create Date: 2026-01-19

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'add_viz_to_letters_001'
down_revision: Union[str, None] = 'add_header_footer_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add visualization_id column to letter_templates table
    # This allows templates to use a visualization (with JOINs) as their data source
    # instead of just a single table
    op.add_column(
        'letter_templates',
        sa.Column('visualization_id', sa.Integer(), nullable=True)
    )

    # Add data_source_type column to indicate whether using 'table' or 'visualization'
    op.add_column(
        'letter_templates',
        sa.Column('data_source_type', sa.String(20), nullable=True, server_default='table')
    )


def downgrade() -> None:
    op.drop_column('letter_templates', 'data_source_type')
    op.drop_column('letter_templates', 'visualization_id')
