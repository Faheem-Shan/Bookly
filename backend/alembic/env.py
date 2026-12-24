"""Alembic environment: database URL from app settings, tables from app.models.

Alembic owns the schema. New database: `alembic upgrade head`. Schema change: edit
app/models, then `alembic revision --autogenerate -m "..."`, review the file, and
`alembic upgrade head`. A database created by the former Django backend is first
stamped with `alembic stamp 0001_baseline` (see docs/DATABASE.md).
"""
from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

import app.models  # noqa: F401  (registers every table on Base.metadata)
from app.core import config as app_config
from app.database.base import Base
from app.database.connection import _sqlalchemy_url

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)
config.set_main_option("sqlalchemy.url", _sqlalchemy_url(app_config.DATABASE_URL))
target_metadata = Base.metadata


def include_object(obj, name, type_, reflected, compare_to):
    """Safety: never propose dropping something that exists only in the database.

    Django created indexes and tables (sessions, admin, permissions, ...) that our models
    don't declare; autogenerate must not remove them. Foreign keys are NOT filtered: Django's
    have no ON DELETE, so the first migration after the switch-over replaces them with the
    ON DELETE rules declared in app/models (docs/MIGRATION.md).
    """
    if reflected and compare_to is None and type_ in ("table", "index", "unique_constraint"):
        return False
    return True


def run_migrations_offline():
    context.configure(url=config.get_main_option("sqlalchemy.url"), target_metadata=target_metadata,
                      include_object=include_object, literal_binds=True, dialect_opts={"paramstyle": "named"})
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online():
    connectable = engine_from_config(config.get_section(config.config_ini_section, {}),
                                     prefix="sqlalchemy.", poolclass=pool.NullPool)
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata, include_object=include_object)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
