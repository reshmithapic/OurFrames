"""photo matches

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-08 18:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('photo_matches',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('photo_id', sa.Uuid(), nullable=False),
    sa.Column('member_id', sa.Uuid(), nullable=False),
    sa.Column('score', sa.Float(), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('user_decided', sa.Boolean(), server_default='false', nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.CheckConstraint("status IN ('confirmed', 'uncertain', 'rejected')", name=op.f('ck_photo_matches_status')),
    sa.ForeignKeyConstraint(['member_id'], ['trip_members.id'], name=op.f('fk_photo_matches_member_id_trip_members'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['photo_id'], ['photos.id'], name=op.f('fk_photo_matches_photo_id_photos'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_photo_matches')),
    sa.UniqueConstraint('photo_id', 'member_id', name='uq_photo_matches_photo_member')
    )
    op.create_index(op.f('ix_photo_matches_photo_id'), 'photo_matches', ['photo_id'], unique=False)
    op.create_index('ix_photo_matches_member_status', 'photo_matches', ['member_id', 'status'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_photo_matches_member_status', table_name='photo_matches')
    op.drop_index(op.f('ix_photo_matches_photo_id'), table_name='photo_matches')
    op.drop_table('photo_matches')
