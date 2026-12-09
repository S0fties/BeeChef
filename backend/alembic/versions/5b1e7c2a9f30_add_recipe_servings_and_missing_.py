"""add recipe servings and missing appliances

Revision ID: 5b1e7c2a9f30
Revises: d8843ea6b9d9
Create Date: 2026-12-09 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = '5b1e7c2a9f30'
down_revision: Union[str, Sequence[str], None] = 'd8843ea6b9d9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('recipes', sa.Column('servings', sa.Integer(), nullable=True))
    op.add_column(
        'recipes',
        sa.Column(
            'missing_appliances',
            postgresql.ARRAY(sa.Text()),
            server_default=sa.text("'{}'::text[]"),
            nullable=False,
        ),
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('recipes', 'missing_appliances')
    op.drop_column('recipes', 'servings')
