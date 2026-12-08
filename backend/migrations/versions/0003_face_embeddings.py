"""face embeddings

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-08 16:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = '0003'
down_revision: Union[str, Sequence[str], None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('face_embeddings',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('photo_id', sa.Uuid(), nullable=False),
    sa.Column('face_index', sa.Integer(), nullable=False),
    sa.Column('embedding', postgresql.ARRAY(sa.REAL()).with_variant(sa.JSON(), 'sqlite'), nullable=False),
    sa.Column('bbox', sa.JSON(), nullable=False),
    sa.Column('det_score', sa.Float(), nullable=False),
    sa.Column('model_version', sa.String(length=100), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['photo_id'], ['photos.id'], name=op.f('fk_face_embeddings_photo_id_photos'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_face_embeddings')),
    sa.UniqueConstraint('photo_id', 'face_index', name='uq_face_embeddings_photo_index')
    )
    op.create_index(op.f('ix_face_embeddings_photo_id'), 'face_embeddings', ['photo_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_face_embeddings_photo_id'), table_name='face_embeddings')
    op.drop_table('face_embeddings')
