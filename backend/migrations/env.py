"""Use DATABASE_URL from the environment or the embedded SQLite connection."""
from alembic import context

from backend.models import Base, DATABASE_URL, make_engine


def migrate(connection):
    context.configure(connection=connection, target_metadata=Base.metadata)
    with context.begin_transaction():
        context.run_migrations()


if context.is_offline_mode():
    context.configure(url=DATABASE_URL, target_metadata=Base.metadata, literal_binds=True)
    with context.begin_transaction():
        context.run_migrations()
elif "connection" in context.config.attributes:
    migrate(context.config.attributes["connection"])
else:
    engine = make_engine(DATABASE_URL)
    with engine.begin() as connection:
        migrate(connection)
    engine.dispose()
