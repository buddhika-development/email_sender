"""add thread labels and the ai sorting setting

Revision ID: 1796487000
Revises: 1796468601
Create Date: 2026-12-05 00:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '1796487000'
down_revision: Union[str, Sequence[str], None] = '1796468601'
branch_labels: Union[str, Sequence[str], None] = ()
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('ai_sorting_enabled', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.create_table('thread_labels',
    sa.Column('user_id', sa.Integer(), nullable=False),
    sa.Column('thread_id', sa.String(length=32), nullable=False),
    sa.Column('last_message_id', sa.String(length=32), nullable=False),
    sa.Column('category', sa.String(length=32), nullable=False),
    sa.Column('is_important', sa.Boolean(), nullable=False),
    sa.Column('provider', sa.String(length=32), nullable=False),
    sa.Column('key_info_encrypted', sa.Text(), nullable=True),
    sa.Column('key_info_message_id', sa.String(length=32), nullable=True),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('user_id', 'thread_id')
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_table('thread_labels')
    op.drop_column('users', 'ai_sorting_enabled')
