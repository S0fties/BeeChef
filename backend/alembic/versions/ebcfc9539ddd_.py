"""empty message

Revision ID: ebcfc9539ddd
Revises: 5ba6fd737bb6, 9f4c2a1b8e7d
Create Date: 2026-12-16 21:14:25.463164

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'ebcfc9539ddd'
down_revision: Union[str, Sequence[str], None] = ('5ba6fd737bb6', '9f4c2a1b8e7d')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
