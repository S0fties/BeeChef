"""merge recipe and shopping migrations

Revision ID: 8d2183941656
Revises: 5b1e7c2a9f30, 5c81ac7f2e10
Create Date: 2026-12-10 01:30:28.689825

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '8d2183941656'
down_revision: Union[str, Sequence[str], None] = ('5b1e7c2a9f30', '5c81ac7f2e10')
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    pass


def downgrade() -> None:
    """Downgrade schema."""
    pass
