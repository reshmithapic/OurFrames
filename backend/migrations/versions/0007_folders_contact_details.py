"""folders, banners, contact details

Revision ID: 0007
Revises: 0006
Create Date: 2026-12-09 10:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0007'
down_revision: Union[str, Sequence[str], None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('folders',
    sa.Column('id', sa.Uuid(), nullable=False),
    sa.Column('trip_id', sa.Uuid(), nullable=False),
    sa.Column('parent_id', sa.Uuid(), nullable=True),
    sa.Column('name', sa.String(length=100), nullable=False),
    sa.Column('banner_type', sa.String(length=50), nullable=True),
    sa.Column('banner_data', sa.LargeBinary(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['trip_id'], ['trips.id'], name=op.f('fk_folders_trip_id_trips'), ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['parent_id'], ['folders.id'], name=op.f('fk_folders_parent_id_folders'), ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id', name=op.f('pk_folders'))
    )
    op.create_index(op.f('ix_folders_trip_id'), 'folders', ['trip_id'], unique=False)
    op.create_index(op.f('ix_folders_parent_id'), 'folders', ['parent_id'], unique=False)
    op.add_column('photos', sa.Column('folder_id', sa.Uuid(), nullable=True))
    op.create_index(op.f('ix_photos_folder_id'), 'photos', ['folder_id'], unique=False)
    op.create_foreign_key(op.f('fk_photos_folder_id_folders'), 'photos', 'folders', ['folder_id'], ['id'], ondelete='CASCADE')
    op.add_column('trips', sa.Column('banner_type', sa.String(length=50), nullable=True))
    op.add_column('trips', sa.Column('banner_data', sa.LargeBinary(), nullable=True))
    op.add_column('users', sa.Column('contact_email', sa.String(length=254), nullable=True))
    op.add_column('users', sa.Column('phone', sa.String(length=20), nullable=True))
    op.add_column('users', sa.Column('phone_verified_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'phone_verified_at')
    op.drop_column('users', 'phone')
    op.drop_column('users', 'contact_email')
    op.drop_column('trips', 'banner_data')
    op.drop_column('trips', 'banner_type')
    op.drop_constraint(op.f('fk_photos_folder_id_folders'), 'photos', type_='foreignkey')
    op.drop_index(op.f('ix_photos_folder_id'), table_name='photos')
    op.drop_column('photos', 'folder_id')
    op.drop_index(op.f('ix_folders_parent_id'), table_name='folders')
    op.drop_index(op.f('ix_folders_trip_id'), table_name='folders')
    op.drop_table('folders')
