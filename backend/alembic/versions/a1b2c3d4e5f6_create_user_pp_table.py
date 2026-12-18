"""create user_pp table

Revision ID: a1b2c3d4e5f6
Revises: 5ba6fd737bb6
Create Date: 2026-12-17 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, Sequence[str], None] = '5ba6fd737bb6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'user_pp',
        sa.Column('pp_id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('photo_data', sa.LargeBinary(), nullable=False),
        sa.Column('mime_type', sa.String(length=20), nullable=False),
        sa.CheckConstraint(
            "mime_type IN ('image/jpeg', 'image/png', 'image/webp')",
            name='ck_user_pp_mime_type',
        ),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('pp_id'),
    )
    op.create_index(op.f('ix_user_pp_user_id'), 'user_pp', ['user_id'], unique=True)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_user_pp_user_id'), table_name='user_pp')
    op.drop_table('user_pp')
