"""empty message

Revision ID: 560daed69713
Revises: 20261210_household_shared, 2547c7e85962
Create Date: 2026-12-14 14:34:21.370140

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '560daed69713'
down_revision: Union[str, Sequence[str], None] = ('20261210_household_shared', '2547c7e85962')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
