"""empty message

Revision ID: 5b62f11f6d57
Revises: a1b2c3d4e5f6, ebcfc9539ddd
Create Date: 2026-12-17 16:00:40.360002

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '5b62f11f6d57'
down_revision: Union[str, Sequence[str], None] = ('a1b2c3d4e5f6', 'ebcfc9539ddd')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
