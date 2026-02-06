"""Add letter_data_sources and generated_letters tables

Revision ID: add_letter_module_001
Revises: add_viz_to_letters_001
Create Date: 2026-02-05

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSON


# revision identifiers, used by Alembic.
revision: str = 'add_letter_module_001'
down_revision: Union[str, None] = 'add_viz_to_letters_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create letter_data_sources table (singleton per tenant)
    op.create_table(
        'letter_data_sources',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('base_table_name', sa.String(255), nullable=True, server_default='emp_basic'),
        sa.Column('base_database_id', sa.Integer(), nullable=True),
        sa.Column('base_table_id', sa.Integer(), nullable=True),
        sa.Column('employee_id_column', sa.String(255), nullable=True, server_default='emp_id'),
        sa.Column('employee_name_column', sa.String(255), nullable=True, server_default='emp_name'),
        sa.Column('extended_visualization_id', sa.Integer(), nullable=True),
        sa.Column('available_columns', JSON, nullable=True, server_default='[]'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_letter_data_sources_id', 'letter_data_sources', ['id'])

    # Create generated_letters table
    # Note: No foreign key to letter_templates due to multi-tenant schema isolation
    op.create_table(
        'generated_letters',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('template_id', sa.Integer(), nullable=True),  # References letter_templates.id (no FK due to multi-tenant)
        sa.Column('template_name', sa.String(255), nullable=False),
        sa.Column('employee_id', sa.String(100), nullable=False),
        sa.Column('employee_name', sa.String(255), nullable=False),
        sa.Column('field_values', JSON, nullable=True, server_default='{}'),
        sa.Column('pdf_data', sa.LargeBinary(), nullable=True),
        sa.Column('pdf_filename', sa.String(255), nullable=True),
        sa.Column('status', sa.String(20), nullable=True, server_default='not_issued'),
        sa.Column('generated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=True),
        sa.Column('issued_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_generated_letters_id', 'generated_letters', ['id'])
    op.create_index('ix_generated_letters_employee_id', 'generated_letters', ['employee_id'])
    op.create_index('ix_generated_letters_status', 'generated_letters', ['status'])


def downgrade() -> None:
    op.drop_index('ix_generated_letters_status', table_name='generated_letters')
    op.drop_index('ix_generated_letters_employee_id', table_name='generated_letters')
    op.drop_index('ix_generated_letters_id', table_name='generated_letters')
    op.drop_table('generated_letters')
    op.drop_index('ix_letter_data_sources_id', table_name='letter_data_sources')
    op.drop_table('letter_data_sources')
