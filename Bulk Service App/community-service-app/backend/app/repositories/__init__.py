from .base import BaseRepository
from .repositories import UserRepository, SocietyRepository, BatchRepository, QuoteRepository
from app.database.connection import get_db

def get_user_repo() -> UserRepository:
    db = get_db()
    return UserRepository(db.users)

def get_society_repo() -> SocietyRepository:
    db = get_db()
    return SocietyRepository(db.societies)

def get_batch_repo() -> BatchRepository:
    db = get_db()
    return BatchRepository(db.batches)

def get_quote_repo() -> QuoteRepository:
    db = get_db()
    return QuoteRepository(db.quotes)

__all__ = [
    "BaseRepository",
    "UserRepository",
    "SocietyRepository",
    "BatchRepository",
    "QuoteRepository",
    "get_user_repo",
    "get_society_repo",
    "get_batch_repo",
    "get_quote_repo"
]
