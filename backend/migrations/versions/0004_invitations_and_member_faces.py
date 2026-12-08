"""invitations and member faces

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-08 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = '0004'
down_revision: Union[str, Sequence[str], None] = '0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('trip_invitations',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('trip_id', sa.Uuid(), nullable=False),
    sa.Column('created_by', sa.Uuid(), nullable=True),
    sa.Column('token_hash', sa.String(length=64), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    sa.ForeignKeyConstraint(['created_by'], ['users.id'], name=op.f('fk_trip_invitations_created_by_users'), ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['trip_id'], ['trips.id'], name=op.f('fk_trip_invitations_trip_id_trips'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_trip_invitations')),
    sa.UniqueConstraint('token_hash', name=op.f('uq_trip_invitations_token_hash'))
    )
    op.create_index(op.f('ix_trip_invitations_trip_id'), 'trip_invitations', ['trip_id'], unique=False)
    op.create_table('member_faces',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('member_id', sa.Uuid(), nullable=False),
    sa.Column('embedding', postgresql.ARRAY(sa.REAL()).with_variant(sa.JSON(), 'sqlite'), nullable=False),
    sa.Column('det_score', sa.Float(), nullable=False),
    sa.Column('model_version', sa.String(length=100), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['member_id'], ['trip_members.id'], name=op.f('fk_member_faces_member_id_trip_members'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_member_faces'))
    )
    op.create_index(op.f('ix_member_faces_member_id'), 'member_faces', ['member_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_member_faces_member_id'), table_name='member_faces')
    op.drop_table('member_faces')
    op.drop_index(op.f('ix_trip_invitations_trip_id'), table_name='trip_invitations')
    op.drop_table('trip_invitations')
