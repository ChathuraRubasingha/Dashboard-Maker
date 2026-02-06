"""Remove foreign key from generated_letters table

Revision ID: remove_generated_letters_fk
Revises: add_letter_module_001
Create Date: 2026-02-05

Foreign keys don't work well with multi-tenant schema isolation.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'remove_generated_letters_fk'
down_revision: Union[str, None] = 'add_letter_module_001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Drop the foreign key constraint
    op.drop_constraint('generated_letters_template_id_fkey', 'generated_letters', type_='foreignkey')


def downgrade() -> None:
    # Re-add the foreign key constraint (not recommended for multi-tenant)
    op.create_foreign_key(
        'generated_letters_template_id_fkey',
        'generated_letters',
        'letter_templates',
        ['template_id'],
        ['id'],
        ondelete='SET NULL'
    )
