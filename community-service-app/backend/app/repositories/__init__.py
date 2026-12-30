from app.database.connection import get_db

from .base import BaseRepository
from .repositories import (
    AuditLogRepository,
    BatchParticipantRepository,
    BatchRepository,
    BookingRepository,
    QuoteRepository,
    RefreshSessionRepository,
    ReviewRepository,
    ServiceSlotRepository,
    ServiceTemplateRepository,
    SocietyMemberRepository,
    SocietyRepository,
    UserRepository,
)


def get_user_repo() -> UserRepository:
    return UserRepository(get_db().users)


def get_society_repo() -> SocietyRepository:
    return SocietyRepository(get_db().societies)


def get_society_member_repo() -> SocietyMemberRepository:
    return SocietyMemberRepository(get_db().society_members)


def get_service_template_repo() -> ServiceTemplateRepository:
    return ServiceTemplateRepository(get_db().service_templates)


def get_batch_repo() -> BatchRepository:
    return BatchRepository(get_db().batches)


def get_batch_participant_repo() -> BatchParticipantRepository:
    return BatchParticipantRepository(get_db().batch_participants)


def get_booking_repo() -> BookingRepository:
    return BookingRepository(get_db().bookings)


def get_quote_repo() -> QuoteRepository:
    return QuoteRepository(get_db().vendor_quotes)


def get_service_slot_repo() -> ServiceSlotRepository:
    return ServiceSlotRepository(get_db().service_slots)


def get_review_repo() -> ReviewRepository:
    return ReviewRepository(get_db().reviews)


def get_refresh_session_repo() -> RefreshSessionRepository:
    return RefreshSessionRepository(get_db().sessions)


def get_audit_log_repo() -> AuditLogRepository:
    return AuditLogRepository(get_db().audit_logs)


__all__ = [
    "BaseRepository",
    "UserRepository",
    "SocietyRepository",
    "SocietyMemberRepository",
    "ServiceTemplateRepository",
    "BatchRepository",
    "BatchParticipantRepository",
    "BookingRepository",
    "QuoteRepository",
    "ReviewRepository",
    "ServiceSlotRepository",
    "RefreshSessionRepository",
    "AuditLogRepository",
    "get_user_repo",
    "get_society_repo",
    "get_society_member_repo",
    "get_service_template_repo",
    "get_batch_repo",
    "get_batch_participant_repo",
    "get_booking_repo",
    "get_quote_repo",
    "get_review_repo",
    "get_service_slot_repo",
    "get_refresh_session_repo",
    "get_audit_log_repo",
]
