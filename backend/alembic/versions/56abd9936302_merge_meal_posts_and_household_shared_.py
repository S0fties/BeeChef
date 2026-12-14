"""merge meal posts and household shared recipes migrations

Revision ID: 56abd9936302
Revises: 20261210_household_shared, 2547c7e85962
Create Date: 2026-12-14 15:41:12.413394

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '56abd9936302'
down_revision: Union[str, Sequence[str], None] = ('20261210_household_shared', '2547c7e85962')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
