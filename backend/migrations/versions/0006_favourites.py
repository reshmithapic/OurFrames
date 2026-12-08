"""favourites

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-08 19:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0006'
down_revision: Union[str, Sequence[str], None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('favourites',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('member_id', sa.Uuid(), nullable=False),
    sa.Column('photo_id', sa.Uuid(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['member_id'], ['trip_members.id'], name=op.f('fk_favourites_member_id_trip_members'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['photo_id'], ['photos.id'], name=op.f('fk_favourites_photo_id_photos'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_favourites')),
    sa.UniqueConstraint('member_id', 'photo_id', name='uq_favourites_member_photo')
    )
    op.create_index(op.f('ix_favourites_member_id'), 'favourites', ['member_id'], unique=False)
    op.create_index(op.f('ix_favourites_photo_id'), 'favourites', ['photo_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_favourites_photo_id'), table_name='favourites')
    op.drop_index(op.f('ix_favourites_member_id'), table_name='favourites')
    op.drop_table('favourites')
