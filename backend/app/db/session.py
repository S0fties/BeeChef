from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
)

SessionLocal = sessionmaker(autoflush=False, bind=engine)

class Base(DeclarativeBase):
    pass

def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def release_connection(db: Session) -> None:
    """Give the connection back to the pool before a slow call, such as an AI request.

    Objects that were already loaded stay usable, and the next query simply takes
    a connection again. Call it before changing anything: it ends the transaction.
    """
    expire_on_commit = db.expire_on_commit
    db.expire_on_commit = False
    try:
        db.commit()
    except SQLAlchemyError:
        # Nothing was changed yet, so only the connection is lost; the next query
        # takes a new one.
        db.rollback()
    finally:
        db.expire_on_commit = expire_on_commit
