"""merge alembic heads

Revision ID: 1a8f08ddef86
Revises: 5b62f11f6d57, acdf300ad9a8
Create Date: 2026-12-20 05:15:19.556893

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1a8f08ddef86'
down_revision: Union[str, Sequence[str], None] = ('5b62f11f6d57', 'acdf300ad9a8')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
