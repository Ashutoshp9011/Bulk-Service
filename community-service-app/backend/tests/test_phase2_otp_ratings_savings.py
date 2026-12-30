import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import unittest

from bson import ObjectId
from fastapi.testclient import TestClient
import httpx

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings
from app.database import connection
from app.main import app
from app.security.jwt import create_access_token
from app.security.rate_limit import rate_limiter
from app.services.savings import parse_reliable_price_to_paise, summarize_savings


class TestPhase2SavingsParserAndFormula(unittest.TestCase):
    def test_parse_reliable_price_to_paise(self):
        self.assertEqual(parse_reliable_price_to_paise("710"), 71000)
        self.assertEqual(parse_reliable_price_to_paise("₹710"), 71000)
        self.assertEqual(parse_reliable_price_to_paise("Rs. 1,250.50"), 125050)
        self.assertEqual(parse_reliable_price_to_paise("INR 500"), 50000)

        for unreliable in (None, "", "   ", "0", "-100", "450-520", "700–900", "N/A", "varies", "~700"):
            self.assertIsNone(parse_reliable_price_to_paise(unreliable), f"Should reject {unreliable!r}")

    def test_summarize_savings_rules(self):
        empty = summarize_savings("resident", [])
        self.assertTrue(empty.savings_available)
        self.assertEqual(empty.total_savings_paise, 0)

        # Negative savings clamped to 0, non-completed ignored
        res_neg = summarize_savings(
            "resident",
            [
                {"_id": "1", "status": "COMPLETED", "unit_count": 2, "unit_price_paise": 80000, "reference_unit_price_paise": 70000},
                {"_id": "2", "status": "SCHEDULED", "unit_count": 2, "unit_price_paise": 40000, "reference_unit_price_paise": 70000},
            ],
        )
        self.assertEqual(res_neg.completed_bookings_count, 1)
        self.assertTrue(res_neg.savings_available)
        self.assertEqual(res_neg.total_savings_paise, 0)

        # Only unavailable reference prices -> savings_available=False, total_savings_paise=None
        unavail = summarize_savings(
            "resident",
            [{"_id": "3", "status": "COMPLETED", "unit_count": 2, "unit_price_paise": 45000, "reference_unit_price_paise": None}],
        )
        self.assertFalse(unavail.savings_available)
        self.assertIsNone(unavail.total_savings_paise)
        self.assertEqual(unavail.unavailable_bookings_count, 1)


class TestPhase2OtpRatingsAndSavingsAPI(unittest.TestCase):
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

    def _wipe_all(self):
        async def _wipe():
            db = connection.get_db()
            for name in (
                "users",
                "societies",
                "society_members",
                "service_templates",
                "batches",
                "batch_participants",
                "vendor_quotes",
                "service_slots",
                "bookings",
                "reviews",
                "audit_logs",
            ):
                await db[name].delete_many({})

        self.client.portal.call(_wipe)

    def test_otp_lifecycle_expiry_attempts_regen_single_use_ratings_and_savings(self):
        self._wipe_all()

        async def _seed():
            db = connection.get_db()
            now = datetime.now(timezone.utc)
            soc = await db.societies.insert_one(
                {"name": "Green Valley", "city": "Pune", "area": "Baner", "pincode": "411045", "active": True}
            )
            sid = str(soc.inserted_id)
            tpl = await db.service_templates.insert_one(
                {
                    "name": "AC Service",
                    "icon": "Snowflake",
                    "unit_label": "AC",
                    "variants": [{"name": "Standard"}],
                    "resident_fields": [],
                    "reference_market_price_paise": 71000,
                    "active": True,
                }
            )
            res1 = await db.users.insert_one(
                {"email": "p2res1@example.com", "name": "Res 1", "role": "resident", "society_id": sid, "status": "active"}
            )
            res2 = await db.users.insert_one(
                {"email": "p2res2@example.com", "name": "Res 2", "role": "resident", "society_id": sid, "status": "active"}
            )
            v1 = await db.users.insert_one(
                {"email": "p2v1@example.com", "name": "Vendor 1", "business_name": "CoolCare", "role": "vendor", "is_verified": True, "rating": 0.0, "jobs_completed": 0, "status": "active"}
            )
            v2 = await db.users.insert_one(
                {"email": "p2v2@example.com", "name": "Vendor 2", "role": "vendor", "is_verified": True, "rating": 0.0, "jobs_completed": 0, "status": "active"}
            )
            await db.society_members.insert_many(
                [
                    {"society_id": sid, "user_id": str(res1.inserted_id), "block": "A", "flat_number": "101", "is_coordinator": True, "joined_at": now},
                    {"society_id": sid, "user_id": str(res2.inserted_id), "block": "B", "flat_number": "202", "is_coordinator": False, "joined_at": now},
                ]
            )

            # Batch 1: template ref 71000, price 450
            b1 = await db.batches.insert_one(
                {
                    "service_name": "AC Service",
                    "service_template_id": str(tpl.inserted_id),
                    "society_id": sid,
                    "target_count": 10,
                    "expected_rate_range": "400-500",
                    "typical_individual_price": "710",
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
            q1 = await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(b1.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "price_per_unit": 450.0,
                    "team_size": 3,
                    "completion_days": 1,
                    "warranty_days": 30,
                    "status": "ACCEPTED",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            await db.batches.update_one({"_id": b1.inserted_id}, {"$set": {"selected_quote_id": str(q1.inserted_id)}})
            await db.batch_participants.insert_one(
                {"batch_id": str(b1.inserted_id), "user_id": str(res1.inserted_id), "unit_count": 2, "details": "2 Split", "joined_at": now}
            )
            s1 = await db.service_slots.insert_one(
                {
                    "batch_id": str(b1.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "starts_at": now + timedelta(hours=3),
                    "ends_at": now + timedelta(hours=5),
                    "capacity": 2,
                    "reserved_count": 0,
                    "is_active": True,
                    "created_at": now,
                }
            )

            # Batch 2: unparseable range typical_individual_price and no template -> unavailable savings
            b2 = await db.batches.insert_one(
                {
                    "service_name": "Deep Clean",
                    "society_id": sid,
                    "target_count": 5,
                    "expected_rate_range": "350-450",
                    "typical_individual_price": "700-900",
                    "join_deadline": now + timedelta(days=3),
                    "service_window": "Sunday",
                    "coordinator_id": str(res1.inserted_id),
                    "status": "VENDOR_SELECTED",
                    "selected_vendor_id": str(v1.inserted_id),
                    "joined_count": 2,
                    "total_units": 2,
                    "vendors_interested": 1,
                    "created_at": now,
                }
            )
            q2 = await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(b2.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "price_per_unit": 500.0,
                    "team_size": 2,
                    "completion_days": 1,
                    "warranty_days": 15,
                    "status": "ACCEPTED",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            await db.batches.update_one({"_id": b2.inserted_id}, {"$set": {"selected_quote_id": str(q2.inserted_id)}})
            await db.batch_participants.insert_many(
                [
                    {"batch_id": str(b2.inserted_id), "user_id": str(res1.inserted_id), "unit_count": 1, "details": "1 Kitchen", "joined_at": now},
                    {"batch_id": str(b2.inserted_id), "user_id": str(res2.inserted_id), "unit_count": 1, "details": "1 Kitchen", "joined_at": now},
                ]
            )
            s2 = await db.service_slots.insert_one(
                {
                    "batch_id": str(b2.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "starts_at": now + timedelta(hours=6),
                    "ends_at": now + timedelta(hours=8),
                    "capacity": 3,
                    "reserved_count": 0,
                    "is_active": True,
                    "created_at": now,
                }
            )
            return {
                "tpl_id": str(tpl.inserted_id),
                "res1_id": str(res1.inserted_id),
                "res2_id": str(res2.inserted_id),
                "v1_id": str(v1.inserted_id),
                "v2_id": str(v2.inserted_id),
                "b1_id": str(b1.inserted_id),
                "b2_id": str(b2.inserted_id),
                "s1_id": str(s1.inserted_id),
                "s2_id": str(s2.inserted_id),
            }

        try:
            ids = self.client.portal.call(_seed)
            r1_hdr = {"Authorization": f"Bearer {create_access_token(ids['res1_id'])}"}
            r2_hdr = {"Authorization": f"Bearer {create_access_token(ids['res2_id'])}"}
            v1_hdr = {"Authorization": f"Bearer {create_access_token(ids['v1_id'])}"}
            v2_hdr = {"Authorization": f"Bearer {create_access_token(ids['v2_id'])}"}

            # 1. Confirm booking 1 -> reference price frozen at 71000 even if template price later changes
            bk1_res = self.client.post("/api/v1/bookings", headers=r1_hdr, json={"batch_id": ids["b1_id"]})
            self.assertEqual(bk1_res.status_code, 201, bk1_res.text)
            bk1_id = bk1_res.json()["_id"]
            self.assertEqual(bk1_res.json()["reference_unit_price_paise"], 71000)

            async def _mutate_template():
                db = connection.get_db()
                await db.service_templates.update_one(
                    {"_id": ObjectId(ids["tpl_id"])},
                    {"$set": {"reference_market_price_paise": 99000}},
                )

            self.client.portal.call(_mutate_template)

            # Cannot generate OTP before scheduling
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=r1_hdr).status_code,
                409,
            )

            # Schedule booking 1 & start it
            self.assertEqual(
                self.client.post(
                    f"/api/v1/bookings/{bk1_id}/schedule",
                    headers=r1_hdr,
                    json={"slot_id": ids["s1_id"]},
                ).status_code,
                200,
            )
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/start", headers=v2_hdr).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/start", headers=v1_hdr).status_code,
                200,
            )

            # Uncompleted booking savings & rating blocked
            sav_pre = self.client.get(f"/api/v1/bookings/{bk1_id}/savings", headers=r1_hdr)
            self.assertEqual(sav_pre.status_code, 200)
            self.assertFalse(sav_pre.json()["savings_available"])
            self.assertIsNone(sav_pre.json()["savings_paise"])
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/rating", headers=r1_hdr, json={"rating": 5}).status_code,
                409,
            )

            # Only owning resident can generate OTP
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=r2_hdr).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=v1_hdr).status_code,
                403,
            )

            otp_res = self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=r1_hdr)
            self.assertEqual(otp_res.status_code, 200, otp_res.text)
            otp1 = otp_res.json()["otp"]
            self.assertEqual(len(otp1), 6)
            self.assertFalse(otp_res.json()["regenerated"])
            self.assertEqual(otp_res.json()["attempts_remaining"], 5)

            # DB stores only hash/salt, NEVER plaintext OTP, and response omits hash/salt
            async def _inspect_stored_otp():
                db = connection.get_db()
                doc = await db.bookings.find_one({"_id": ObjectId(bk1_id)})
                self.assertIn("otp_hash", doc)
                self.assertIn("otp_salt", doc)
                self.assertNotIn("otp", doc)
                self.assertNotEqual(doc["otp_hash"], otp1)

            self.client.portal.call(_inspect_stored_otp)
            bk_get = self.client.get(f"/api/v1/bookings/{bk1_id}", headers=r1_hdr)
            self.assertNotIn("otp_hash", bk_get.json())
            self.assertNotIn("otp_salt", bk_get.json())

            # Unassigned vendor rejected (403); does NOT burn resident's OTP attempts
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v2_hdr, json={"otp": otp1}).status_code,
                403,
            )

            # 5 wrong attempts exhaust limit; 6th attempt even with real OTP fails with 429
            wrong_otp = "000000" if otp1 != "000000" else "999999"
            for i in range(4):
                r_bad = self.client.post(
                    f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": wrong_otp}
                )
                self.assertEqual(r_bad.status_code, 400, f"Attempt {i+1}: {r_bad.text}")
            r_5th = self.client.post(
                f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": wrong_otp}
            )
            self.assertEqual(r_5th.status_code, 429)
            r_locked = self.client.post(
                f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp1}
            )
            self.assertEqual(r_locked.status_code, 429)

            # Regenerate OTP -> resets attempts, invalidates otp1, enforces 10-min expiry
            regen_res = self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=r1_hdr)
            self.assertEqual(regen_res.status_code, 200)
            self.assertTrue(regen_res.json()["regenerated"])
            self.assertEqual(regen_res.json()["attempts_remaining"], 5)
            otp2 = regen_res.json()["otp"]

            if otp1 != otp2:
                self.assertEqual(
                    self.client.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp1}).status_code,
                    400,
                )

            # Backdate expiry -> rejected as expired (400)
            async def _expire_otp():
                db = connection.get_db()
                await db.bookings.update_one(
                    {"_id": ObjectId(bk1_id)},
                    {"$set": {"otp_expires_at": datetime.now(timezone.utc) - timedelta(seconds=5)}},
                )

            self.client.portal.call(_expire_otp)
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp2}).status_code,
                400,
            )

            # Regenerate fresh valid OTP and test concurrent single-use completion
            otp3 = self.client.post(f"/api/v1/bookings/{bk1_id}/completion-otp", headers=r1_hdr).json()["otp"]

            async def _concurrent_complete():
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                    a, b = await asyncio.gather(
                        ac.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp3}),
                        ac.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp3}),
                    )
                return sorted([a.status_code, b.status_code])

            statuses = self.client.portal.call(_concurrent_complete)
            self.assertEqual(statuses, [200, 409])

            # Replay fails with 409; batch 1 is now COMPLETED; vendor jobs_completed == 1
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/complete", headers=v1_hdr, json={"otp": otp3}).status_code,
                409,
            )
            self.assertEqual(
                self.client.get(f"/api/v1/batches/{ids['b1_id']}", headers=r1_hdr).json()["status"],
                "COMPLETED",
            )

            # Booking 1 savings uses FROZEN 71000 ref (not mutated 99000): (71000 - 45000) * 2 = 52000
            sav_post = self.client.get(f"/api/v1/bookings/{bk1_id}/savings", headers=r1_hdr)
            self.assertEqual(sav_post.status_code, 200)
            self.assertTrue(sav_post.json()["savings_available"])
            self.assertEqual(sav_post.json()["reference_unit_price_paise"], 71000)
            self.assertEqual(sav_post.json()["savings_paise"], 52000)

            # Ratings RBAC + duplicate block
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/rating", headers=r2_hdr, json={"rating": 5}).status_code,
                403,
            )
            rate1 = self.client.post(
                f"/api/v1/bookings/{bk1_id}/rating",
                headers=r1_hdr,
                json={"rating": 5, "tags": ["On time", "Professional"], "comment": "Great service"},
            )
            self.assertEqual(rate1.status_code, 201, rate1.text)
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk1_id}/rating", headers=r1_hdr, json={"rating": 4}).status_code,
                409,
            )

            # Second booking on Batch 2 (res2) with unparseable range -> unavailable savings + second rating averages to 4.0
            bk2_res = self.client.post("/api/v1/bookings", headers=r2_hdr, json={"batch_id": ids["b2_id"]})
            self.assertEqual(bk2_res.status_code, 201)
            self.assertIsNone(bk2_res.json()["reference_unit_price_paise"])
            bk2_id = bk2_res.json()["_id"]
            self.client.post(f"/api/v1/bookings/{bk2_id}/schedule", headers=r2_hdr, json={"slot_id": ids["s2_id"]})
            bk2_otp = self.client.post(f"/api/v1/bookings/{bk2_id}/completion-otp", headers=r2_hdr).json()["otp"]
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk2_id}/complete", headers=v1_hdr, json={"otp": bk2_otp}).status_code,
                200,
            )
            self.assertEqual(
                self.client.post(f"/api/v1/bookings/{bk2_id}/rating", headers=r2_hdr, json={"rating": 3}).status_code,
                201,
            )

            v_reviews = self.client.get(f"/api/v1/reviews/vendor/{ids['v1_id']}", headers=r1_hdr)
            self.assertEqual(v_reviews.status_code, 200)
            self.assertEqual(v_reviews.json()["average_rating"], 4.0)
            self.assertEqual(v_reviews.json()["review_count"], 2)

            # Savings endpoints: res2 only has unavailable ref -> unavailable; res1 has 52000; society has 52000 across 2 completed
            r2_sav = self.client.get("/api/v1/savings/me", headers=r2_hdr).json()
            self.assertEqual(r2_sav["completed_bookings_count"], 1)
            self.assertFalse(r2_sav["savings_available"])
            self.assertIsNone(r2_sav["total_savings_paise"])

            r1_sav = self.client.get("/api/v1/savings/me", headers=r1_hdr).json()
            self.assertTrue(r1_sav["savings_available"])
            self.assertEqual(r1_sav["total_savings_paise"], 52000)

            soc_sav = self.client.get("/api/v1/savings/society", headers=r1_hdr).json()
            self.assertEqual(soc_sav["completed_bookings_count"], 2)
            self.assertEqual(soc_sav["counted_bookings_count"], 1)
            self.assertEqual(soc_sav["unavailable_bookings_count"], 1)
            self.assertEqual(soc_sav["total_savings_paise"], 52000)
            self.assertEqual(self.client.get("/api/v1/savings/me", headers=v1_hdr).status_code, 403)
        finally:
            self._wipe_all()
