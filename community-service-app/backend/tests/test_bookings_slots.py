import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import unittest

from bson import ObjectId
from fastapi.testclient import TestClient

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings
from app.database import connection
from app.main import app
from app.security.jwt import create_access_token
from app.security.rate_limit import rate_limiter


class TestBookingsAndSlotsAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._original_db_name = settings.MONGODB_DATABASE
        settings.MONGODB_DATABASE = "bulk_service_test"
        asyncio.run(connection.close_mongo_connection())
        cls._tc_cm = TestClient(app)
        cls.client = cls._tc_cm.__enter__()

    @classmethod
    def tearDownClass(cls) -> None:
        try:
            cls._tc_cm.__exit__(None, None, None)
        finally:
            settings.MONGODB_DATABASE = cls._original_db_name

    def setUp(self) -> None:
        rate_limiter.clear()

    def test_bookings_and_slots_rbac_listing_and_validation(self):
        async def _seed():
            db = connection.get_db()
            for name in (
                "users",
                "societies",
                "society_members",
                "batches",
                "batch_participants",
                "vendor_quotes",
                "service_slots",
                "bookings",
            ):
                await db[name].delete_many({})

            now = datetime.now(timezone.utc)
            soc = await db.societies.insert_one(
                {"name": "Green Valley", "city": "Pune", "area": "Baner", "pincode": "411045", "active": True}
            )
            sid = str(soc.inserted_id)

            res1 = await db.users.insert_one(
                {"email": "res1_bs@example.com", "name": "Res1", "role": "resident", "society_id": sid, "status": "active"}
            )
            res2 = await db.users.insert_one(
                {"email": "res2_bs@example.com", "name": "Res2", "role": "resident", "society_id": sid, "status": "active"}
            )
            v1 = await db.users.insert_one(
                {"email": "v1_bs@example.com", "name": "V1", "business_name": "CoolCare", "role": "vendor", "is_verified": True, "status": "active"}
            )
            v2 = await db.users.insert_one(
                {"email": "v2_bs@example.com", "name": "V2", "role": "vendor", "is_verified": True, "status": "active"}
            )
            unv = await db.users.insert_one(
                {"email": "unv_bs@example.com", "name": "Unv", "role": "vendor", "is_verified": False, "status": "active"}
            )

            await db.society_members.insert_many(
                [
                    {"society_id": sid, "user_id": str(res1.inserted_id), "block": "A", "flat_number": "101", "is_coordinator": True, "joined_at": now},
                    {"society_id": sid, "user_id": str(res2.inserted_id), "block": "B", "flat_number": "202", "is_coordinator": False, "joined_at": now},
                ]
            )

            open_batch = await db.batches.insert_one(
                {
                    "service_name": "AC Service",
                    "society_id": sid,
                    "target_count": 10,
                    "expected_rate_range": "400-500",
                    "typical_individual_price": "700",
                    "join_deadline": now + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(res1.inserted_id),
                    "status": "BIDDING",
                    "joined_count": 1,
                    "total_units": 2,
                    "vendors_interested": 1,
                    "created_at": now,
                }
            )
            awarded_batch = await db.batches.insert_one(
                {
                    "service_name": "AC Service",
                    "society_id": sid,
                    "target_count": 10,
                    "expected_rate_range": "400-500",
                    "typical_individual_price": "700",
                    "join_deadline": now + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(res1.inserted_id),
                    "status": "VENDOR_SELECTED",
                    "selected_vendor_id": str(v1.inserted_id),
                    "joined_count": 1,
                    "total_units": 2,
                    "vendors_interested": 1,
                    "created_at": now,
                }
            )
            quote = await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(awarded_batch.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "price_per_unit": 450.25,
                    "team_size": 3,
                    "completion_days": 2,
                    "warranty_days": 30,
                    "status": "ACCEPTED",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            await db.batches.update_one(
                {"_id": awarded_batch.inserted_id},
                {"$set": {"selected_quote_id": str(quote.inserted_id)}},
            )
            await db.batch_participants.insert_one(
                {
                    "batch_id": str(awarded_batch.inserted_id),
                    "user_id": str(res1.inserted_id),
                    "unit_count": 2,
                    "details": "2 Split AC",
                    "joined_at": now,
                }
            )
            return (
                str(res1.inserted_id),
                str(res2.inserted_id),
                str(v1.inserted_id),
                str(v2.inserted_id),
                str(unv.inserted_id),
                str(open_batch.inserted_id),
                str(awarded_batch.inserted_id),
            )

        async def _cleanup():
            db = connection.get_db()
            for name in (
                "users",
                "societies",
                "society_members",
                "batches",
                "batch_participants",
                "vendor_quotes",
                "service_slots",
                "bookings",
            ):
                await db[name].delete_many({})

        res1_id, res2_id, v1_id, v2_id, unv_id, open_bid, awarded_bid = self.client.portal.call(_seed)
        try:
            r1_hdr = {"Authorization": f"Bearer {create_access_token(res1_id)}"}
            r2_hdr = {"Authorization": f"Bearer {create_access_token(res2_id)}"}
            v1_hdr = {"Authorization": f"Bearer {create_access_token(v1_id)}"}
            v2_hdr = {"Authorization": f"Bearer {create_access_token(v2_id)}"}
            unv_hdr = {"Authorization": f"Bearer {create_access_token(unv_id)}"}

            # Slot validation & RBAC
            start_dt = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
            end_dt = (datetime.now(timezone.utc) + timedelta(days=1, hours=2)).isoformat()
            self.assertEqual(
                self.client.post(
                    "/api/v1/slots",
                    headers=v2_hdr,
                    json={"batch_id": awarded_bid, "starts_at": start_dt, "ends_at": end_dt, "capacity": 1},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    "/api/v1/slots",
                    headers=v1_hdr,
                    json={"batch_id": open_bid, "starts_at": start_dt, "ends_at": end_dt, "capacity": 1},
                ).status_code,
                403,
            )

            # Invalid IDs and unauthorized booking confirm
            self.assertEqual(
                self.client.post("/api/v1/bookings", headers=r1_hdr, json={"batch_id": "bad"}).status_code,
                400,
            )
            self.assertEqual(
                self.client.post("/api/v1/bookings", headers=r2_hdr, json={"batch_id": awarded_bid}).status_code,
                403,
            )

            # Confirm booking & reject duplicate
            confirm_res = self.client.post(
                "/api/v1/bookings", headers=r1_hdr, json={"batch_id": awarded_bid}
            )
            self.assertEqual(confirm_res.status_code, 201, confirm_res.text)
            booking = confirm_res.json()
            booking_id = booking["_id"]
            self.assertEqual(booking["unit_price_paise"], 45025)
            self.assertEqual(booking["unit_label"], "A-101")
            self.assertEqual(
                self.client.post("/api/v1/bookings", headers=r1_hdr, json={"batch_id": awarded_bid}).status_code,
                409,
            )

            # Create slot + list bookings + detail RBAC
            slot_res = self.client.post(
                "/api/v1/slots",
                headers=v1_hdr,
                json={"batch_id": awarded_bid, "starts_at": start_dt, "ends_at": end_dt, "capacity": 1},
            )
            self.assertEqual(slot_res.status_code, 201, slot_res.text)
            slot_id = slot_res.json()["_id"]

            # Unverified vendor cannot list bookings; non-owner resident/vendor gets 403 on detail
            self.assertEqual(self.client.get("/api/v1/bookings", headers=unv_hdr).status_code, 403)
            self.assertEqual(self.client.get(f"/api/v1/bookings/{booking_id}", headers=r2_hdr).status_code, 403)
            self.assertEqual(self.client.get(f"/api/v1/bookings/{booking_id}", headers=v2_hdr).status_code, 403)
            self.assertEqual(self.client.get("/api/v1/bookings/bad-id", headers=r1_hdr).status_code, 400)
            self.assertEqual(
                self.client.get(f"/api/v1/bookings/{ObjectId()}", headers=r1_hdr).status_code, 404
            )

            # Resident & assigned vendor both see the booking in list and detail
            r1_list = self.client.get("/api/v1/bookings", headers=r1_hdr)
            v1_list = self.client.get("/api/v1/bookings", headers=v1_hdr)
            self.assertEqual(r1_list.status_code, 200)
            self.assertEqual(len(r1_list.json()), 1)
            self.assertEqual(v1_list.status_code, 200)
            self.assertEqual(len(v1_list.json()), 1)

            # Schedule booking atomically & verify slot availability becomes 0
            sched_res = self.client.post(
                f"/api/v1/bookings/{booking_id}/schedule",
                headers=r1_hdr,
                json={"slot_id": slot_id},
            )
            self.assertEqual(sched_res.status_code, 200, sched_res.text)
            self.assertEqual(sched_res.json()["status"], "SCHEDULED")
            self.assertEqual(sched_res.json()["slot_id"], slot_id)

            slots_after = self.client.get(f"/api/v1/slots?batch_id={awarded_bid}", headers=v1_hdr)
            self.assertEqual(slots_after.status_code, 200)
            self.assertEqual(slots_after.json()[0]["available_capacity"], 0)
        finally:
            self.client.portal.call(_cleanup)
