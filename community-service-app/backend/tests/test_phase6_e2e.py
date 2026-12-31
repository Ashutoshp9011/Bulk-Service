import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import unittest
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient
import httpx

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings
from app.database import connection
from app.main import app
from app.security.jwt import create_access_token, create_refresh_token
from app.security.rate_limit import rate_limiter


def _google_payload(
    sub: str,
    email: str,
    name: str,
    email_verified: bool = True,
    aud: str | None = None,
    iss: str = "https://accounts.google.com",
) -> dict:
    return {
        "sub": sub,
        "email": email,
        "email_verified": email_verified,
        "name": name,
        "picture": "https://example.com/avatar.png",
        "aud": aud or settings.google_allowed_client_ids_list[0],
        "iss": iss,
    }


async def _wipe_test_collections(db) -> None:
    for name in await db.list_collection_names():
        try:
            await db.drop_collection(name)
        except Exception:
            await db[name].delete_many({})


class TestPhase6ComprehensiveE2E(unittest.TestCase):
    """Comprehensive Phase 6 E2E, RBAC, negative, edge-case, and concurrency test suite."""

    def setUp(self) -> None:
        rate_limiter.clear()

    @classmethod
    def setUpClass(cls) -> None:
        cls._original_db_name = settings.MONGODB_DATABASE
        cls.test_db_name = "bulk_service_test"
        settings.MONGODB_DATABASE = cls.test_db_name

        asyncio.run(connection.close_mongo_connection())
        cls._tc_cm = TestClient(app)
        cls.client = cls._tc_cm.__enter__()

        async def _setup():
            db = connection.get_db()
            await _wipe_test_collections(db)
            await db.users.create_index("email", unique=True)
            await db.society_members.create_index("user_id", unique=True)
            await db.batch_participants.create_index(
                [("batch_id", 1), ("user_id", 1)], unique=True
            )
            await db.vendor_quotes.create_index(
                [("batch_id", 1), ("vendor_id", 1)], unique=True
            )
            soc = await db.societies.insert_one(
                {
                    "name": "Green Valley Residency",
                    "city": "Pune",
                    "area": "Baner",
                    "pincode": "411045",
                    "active": True,
                }
            )
            tpl = await db.service_templates.insert_one(
                {
                    "name": "AC Service",
                    "icon": "Snowflake",
                    "unit_label": "AC",
                    "variants": [{"name": "Standard Service"}],
                    "resident_fields": [],
                    "reference_market_price_paise": 71000,
                    "active": True,
                }
            )
            return str(soc.inserted_id), str(tpl.inserted_id)

        cls.society_id, cls.template_id = cls.client.portal.call(_setup)

    @classmethod
    def tearDownClass(cls) -> None:
        async def _cleanup():
            await _wipe_test_collections(connection.get_db())

        try:
            cls.client.portal.call(_cleanup)
        finally:
            cls._tc_cm.__exit__(None, None, None)
            settings.MONGODB_DATABASE = cls._original_db_name

    def _login(
        self,
        sub: str,
        email: str,
        name: str,
        role: str = "resident",
    ) -> dict:
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload(sub, email, name),
        ):
            res = self.client.post(
                "/api/v1/auth/google", json={"id_token": f"tok-{sub}", "role": role}
            )
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def test_01_auth_negative_expired_tampered_and_suspended_users(self):
        # Wrong audience and issuer
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("s1", "a@example.com", "A", aud="wrong-aud"),
        ):
            self.assertEqual(
                self.client.post("/api/v1/auth/google", json={"id_token": "x"}).status_code,
                401,
            )
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("s1", "a@example.com", "A", iss="https://evil.example"),
        ):
            self.assertEqual(
                self.client.post("/api/v1/auth/google", json={"id_token": "x"}).status_code,
                401,
            )

        # Empty token rejected 422
        self.assertEqual(
            self.client.post("/api/v1/auth/google", json={"id_token": "   "}).status_code,
            422,
        )

        auth = self._login("sub-exp", "exp@example.com", "Exp User")
        uid = auth["user"]["_id"]

        # Expired access token -> 401
        expired_access = create_access_token(uid, expires_delta=timedelta(seconds=-5))
        self.assertEqual(
            self.client.get(
                "/api/v1/auth/me", headers={"Authorization": f"Bearer {expired_access}"}
            ).status_code,
            401,
        )

        # Tampered token -> 401
        self.assertEqual(
            self.client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {auth['access_token']}tampered"},
            ).status_code,
            401,
        )

        # Access token cannot be passed to /auth/refresh
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh", json={"refresh_token": auth["access_token"]}
            ).status_code,
            401,
        )

        # Suspend user -> access, refresh, and login all return 403
        async def _suspend():
            await connection.get_db().users.update_one(
                {"_id": ObjectId(uid)}, {"$set": {"status": "suspended"}}
            )

        self.client.portal.call(_suspend)
        self.assertEqual(
            self.client.get(
                "/api/v1/auth/me",
                headers={"Authorization": f"Bearer {auth['access_token']}"},
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/auth/refresh", json={"refresh_token": auth["refresh_token"]}
            ).status_code,
            403,
        )
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("sub-exp", "exp@example.com", "Exp User"),
        ):
            self.assertEqual(
                self.client.post("/api/v1/auth/google", json={"id_token": "tok"}).status_code,
                403,
            )

    def test_02_unverified_vendor_batch_opportunity_visibility(self):
        unverified_vendor = self._login("sub-unv-v", "unvv@example.com", "Unv Vendor", role="vendor")
        v_hdr = {"Authorization": f"Bearer {unverified_vendor['access_token']}"}
        res = self.client.get("/api/v1/batches", headers=v_hdr)
        self.assertEqual(res.status_code, 403, f"Unverified vendor accessed opportunities: {res.status_code}")

    def test_verified_vendor_only_sees_matching_opportunities(self):
        vendor = self._login(
            "sub-matched-vendor",
            "matched-vendor@example.com",
            "Matched Vendor",
            role="vendor",
        )
        vendor_id = vendor["user"]["_id"]
        second_society_id = ObjectId()
        matching_batch_id = ObjectId()
        wrong_service_batch_id = ObjectId()
        wrong_pincode_batch_id = ObjectId()

        async def _seed_matching_opportunities():
            db = connection.get_db()
            await db.users.update_one(
                {"_id": ObjectId(vendor_id)},
                {
                    "$set": {
                        "is_verified": True,
                        "service_categories": ["ac service"],
                        "service_pincodes": ["411045"],
                    }
                },
            )
            await db.societies.insert_one(
                {
                    "_id": second_society_id,
                    "name": "Blue Ridge",
                    "city": "Pune",
                    "pincode": "411057",
                    "active": True,
                }
            )
            shared_batch = {
                "target_count": 10,
                "expected_rate_range": "₹450–₹520",
                "typical_individual_price": "₹650–₹750",
                "join_deadline": datetime.now(timezone.utc) + timedelta(days=3),
                "service_window": "Weekend",
                "coordinator_id": str(ObjectId()),
                "status": "BIDDING",
                "joined_count": 5,
                "total_units": 8,
                "vendors_interested": 0,
                "selected_vendor_id": None,
                "selected_quote_id": None,
                "created_at": datetime.now(timezone.utc),
            }
            await db.batches.insert_many(
                [
                    {
                        **shared_batch,
                        "_id": matching_batch_id,
                        "service_name": "AC Service",
                        "society_id": self.society_id,
                    },
                    {
                        **shared_batch,
                        "_id": wrong_service_batch_id,
                        "service_name": "Plumbing",
                        "society_id": self.society_id,
                    },
                    {
                        **shared_batch,
                        "_id": wrong_pincode_batch_id,
                        "service_name": "AC Service",
                        "society_id": str(second_society_id),
                    },
                ]
            )

        self.client.portal.call(_seed_matching_opportunities)
        headers = {"Authorization": f"Bearer {vendor['access_token']}"}
        response = self.client.get("/api/v1/batches", headers=headers)

        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual([item["_id"] for item in response.json()], [str(matching_batch_id)])
        self.assertFalse(
            {"resident_name", "email", "phone", "flat_number"}
            & set(response.json()[0])
        )

    def test_service_slots_require_awarded_vendor_and_batch_participation(self):
        vendor = self._login(
            "sub-slot-vendor", "slot-vendor@example.com", "Slot Vendor", role="vendor"
        )
        resident = self._login(
            "sub-slot-resident",
            "slot-resident@example.com",
            "Slot Resident",
        )
        other_vendor = self._login(
            "sub-other-slot-vendor",
            "other-slot-vendor@example.com",
            "Other Slot Vendor",
            role="vendor",
        )
        batch_id = ObjectId()

        async def _seed_slot_batch():
            db = connection.get_db()
            await db.users.update_many(
                {
                    "_id": {
                        "$in": [
                            ObjectId(vendor["user"]["_id"]),
                            ObjectId(other_vendor["user"]["_id"]),
                        ]
                    }
                },
                {"$set": {"is_verified": True}},
            )
            await db.batches.insert_one(
                {
                    "_id": batch_id,
                    "service_name": "AC Service",
                    "society_id": self.society_id,
                    "target_count": 1,
                    "expected_rate_range": "450-520",
                    "typical_individual_price": "710",
                    "join_deadline": datetime.now(timezone.utc) + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(ObjectId()),
                    "status": "VENDOR_SELECTED",
                    "joined_count": 1,
                    "total_units": 1,
                    "vendors_interested": 1,
                    "selected_vendor_id": vendor["user"]["_id"],
                    "selected_quote_id": str(ObjectId()),
                }
            )
            await db.society_members.insert_one(
                {
                    "society_id": self.society_id,
                    "user_id": resident["user"]["_id"],
                    "block": "A",
                    "flat_number": "101",
                    "is_coordinator": False,
                }
            )
            await db.batch_participants.insert_one(
                {
                    "batch_id": str(batch_id),
                    "user_id": resident["user"]["_id"],
                    "unit_count": 1,
                    "details": "",
                    "joined_at": datetime.now(timezone.utc),
                }
            )

        self.client.portal.call(_seed_slot_batch)
        starts_at = datetime.now(timezone.utc) + timedelta(days=1)
        slot_payload = {
            "batch_id": str(batch_id),
            "starts_at": starts_at.isoformat(),
            "ends_at": (starts_at + timedelta(hours=1)).isoformat(),
            "capacity": 2,
        }
        vendor_headers = {"Authorization": f"Bearer {vendor['access_token']}"}
        other_vendor_headers = {
            "Authorization": f"Bearer {other_vendor['access_token']}"
        }
        resident_headers = {"Authorization": f"Bearer {resident['access_token']}"}

        created = self.client.post(
            "/api/v1/slots", headers=vendor_headers, json=slot_payload
        )
        self.assertEqual(created.status_code, 201, created.text)
        self.assertEqual(created.json()["available_capacity"], 2)

        denied_vendor = self.client.post(
            "/api/v1/slots", headers=other_vendor_headers, json=slot_payload
        )
        self.assertEqual(denied_vendor.status_code, 403)

        visible_slots = self.client.get(
            "/api/v1/slots",
            headers=resident_headers,
            params={"batch_id": str(batch_id)},
        )
        self.assertEqual(visible_slots.status_code, 200, visible_slots.text)
        self.assertEqual([slot["_id"] for slot in visible_slots.json()], [created.json()["_id"]])

        invalid_window = {
            **slot_payload,
            "starts_at": starts_at.replace(tzinfo=None).isoformat(),
        }
        invalid = self.client.post(
            "/api/v1/slots", headers=vendor_headers, json=invalid_window
        )
        self.assertEqual(invalid.status_code, 422)

    def test_residents_confirm_and_schedule_with_atomic_slot_capacity(self):
        vendor = self._login(
            "sub-booking-vendor",
            "booking-vendor@example.com",
            "Booking Vendor",
            role="vendor",
        )
        resident_one = self._login(
            "sub-booking-resident-one",
            "booking-resident-one@example.com",
            "Booking Resident One",
        )
        resident_two = self._login(
            "sub-booking-resident-two",
            "booking-resident-two@example.com",
            "Booking Resident Two",
        )
        outsider = self._login(
            "sub-booking-outsider",
            "booking-outsider@example.com",
            "Booking Outsider",
        )
        batch_id = ObjectId()
        quote_id = ObjectId()
        slot_id = ObjectId()
        slot_start = datetime.now(timezone.utc) + timedelta(days=1)

        async def _seed_booking_flow():
            db = connection.get_db()
            await db.bookings.create_index(
                [("batch_id", 1), ("resident_user_id", 1)], unique=True
            )
            await db.users.update_one(
                {"_id": ObjectId(vendor["user"]["_id"])},
                {
                    "$set": {
                        "is_verified": True,
                        "business_name": "Reliable Repairs",
                    }
                },
            )
            await db.batches.insert_one(
                {
                    "_id": batch_id,
                    "service_name": "AC Service",
                    "society_id": self.society_id,
                    "target_count": 2,
                    "expected_rate_range": "450-520",
                    "typical_individual_price": "710",
                    "join_deadline": datetime.now(timezone.utc) + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(ObjectId()),
                    "status": "VENDOR_SELECTED",
                    "joined_count": 2,
                    "total_units": 3,
                    "vendors_interested": 1,
                    "selected_vendor_id": vendor["user"]["_id"],
                    "selected_quote_id": str(quote_id),
                }
            )
            await db.vendor_quotes.insert_one(
                {
                    "_id": quote_id,
                    "batch_id": str(batch_id),
                    "vendor_id": vendor["user"]["_id"],
                    "price_per_unit": 450.25,
                    "team_size": 3,
                    "completion_days": 2,
                    "warranty_days": 30,
                    "status": "ACCEPTED",
                }
            )
            await db.service_slots.insert_one(
                {
                    "_id": slot_id,
                    "batch_id": str(batch_id),
                    "vendor_id": vendor["user"]["_id"],
                    "starts_at": slot_start,
                    "ends_at": slot_start + timedelta(hours=1),
                    "capacity": 1,
                    "reserved_count": 0,
                    "is_active": True,
                    "created_at": datetime.now(timezone.utc),
                }
            )
            await db.society_members.insert_many(
                [
                    {
                        "society_id": self.society_id,
                        "user_id": resident["user"]["_id"],
                        "block": "A",
                        "flat_number": flat,
                        "is_coordinator": False,
                    }
                    for resident, flat in (
                        (resident_one, "101"),
                        (resident_two, "102"),
                    )
                ]
            )
            await db.batch_participants.insert_many(
                [
                    {
                        "batch_id": str(batch_id),
                        "user_id": resident["user"]["_id"],
                        "unit_count": units,
                        "details": "",
                        "joined_at": datetime.now(timezone.utc),
                    }
                    for resident, units in ((resident_one, 2), (resident_two, 1))
                ]
            )

        self.client.portal.call(_seed_booking_flow)
        resident_one_headers = {
            "Authorization": f"Bearer {resident_one['access_token']}"
        }
        resident_two_headers = {
            "Authorization": f"Bearer {resident_two['access_token']}"
        }
        vendor_headers = {"Authorization": f"Bearer {vendor['access_token']}"}

        confirmed_one = self.client.post(
            "/api/v1/bookings",
            headers=resident_one_headers,
            json={"batch_id": str(batch_id)},
        )
        self.assertEqual(confirmed_one.status_code, 201, confirmed_one.text)
        booking_one = confirmed_one.json()
        self.assertEqual(booking_one["status"], "CONFIRMED")
        self.assertEqual(booking_one["unit_count"], 2)
        self.assertEqual(booking_one["unit_price_paise"], 45025)
        self.assertEqual(booking_one["unit_label"], "A-101")
        self.assertEqual(booking_one["vendor_business_name"], "Reliable Repairs")
        self.assertNotIn("resident_user_id", booking_one)

        confirmed_two = self.client.post(
            "/api/v1/bookings",
            headers=resident_two_headers,
            json={"batch_id": str(batch_id)},
        )
        self.assertEqual(confirmed_two.status_code, 201, confirmed_two.text)
        duplicate = self.client.post(
            "/api/v1/bookings",
            headers=resident_one_headers,
            json={"batch_id": str(batch_id)},
        )
        self.assertEqual(duplicate.status_code, 409)

        scheduled_one = self.client.post(
            f"/api/v1/bookings/{booking_one['_id']}/schedule",
            headers=resident_one_headers,
            json={"slot_id": str(slot_id)},
        )
        self.assertEqual(scheduled_one.status_code, 200, scheduled_one.text)
        self.assertEqual(scheduled_one.json()["status"], "SCHEDULED")

        overbooked = self.client.post(
            f"/api/v1/bookings/{confirmed_two.json()['_id']}/schedule",
            headers=resident_two_headers,
            json={"slot_id": str(slot_id)},
        )
        self.assertEqual(overbooked.status_code, 409)

        async def _read_reservations():
            db = connection.get_db()
            slot = await db.service_slots.find_one({"_id": slot_id})
            batch = await db.batches.find_one({"_id": batch_id})
            return slot["reserved_count"], batch["status"]

        reserved_count, batch_status = self.client.portal.call(_read_reservations)
        self.assertEqual(reserved_count, 1)
        self.assertEqual(batch_status, "SCHEDULING")
        self.assertEqual(
            self.client.get("/api/v1/bookings", headers=resident_one_headers).status_code,
            200,
        )
        self.assertEqual(
            self.client.get("/api/v1/bookings", headers=vendor_headers).status_code,
            200,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/bookings/{booking_one['_id']}",
                headers={"Authorization": f"Bearer {outsider['access_token']}"},
            ).status_code,
            403,
        )

    def test_03_quote_concurrency_and_isolation_bugs(self):
        coord = self._login("sub-q-coord", "qcoord@example.com", "Q Coord")
        v1 = self._login("sub-q-v1", "qv1@example.com", "Vendor 1", role="vendor")
        v2 = self._login("sub-q-v2", "qv2@example.com", "Vendor 2", role="vendor")

        c_hdr = {"Authorization": f"Bearer {coord['access_token']}"}
        v1_hdr = {"Authorization": f"Bearer {v1['access_token']}"}
        v2_hdr = {"Authorization": f"Bearer {v2['access_token']}"}

        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.society_id}/join",
                headers=c_hdr,
                json={"block": "A", "flat_number": "101"},
            ).status_code,
            201,
        )

        async def _setup_roles():
            db = connection.get_db()
            await db.society_members.update_one(
                {"society_id": self.society_id, "user_id": coord["user"]["_id"]},
                {"$set": {"is_coordinator": True}},
            )
            await db.users.update_many(
                {"_id": {"$in": [ObjectId(v1["user"]["_id"]), ObjectId(v2["user"]["_id"])]}},
                {"$set": {"is_verified": True}},
            )

        self.client.portal.call(_setup_roles)

        batch = self.client.post(
            "/api/v1/batches",
            headers=c_hdr,
            json={
                "service_name": "AC Service",
                "society_id": self.society_id,
                "target_count": 10,
                "expected_rate_range": "450-520",
                "typical_individual_price": "710",
                "join_deadline": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
                "service_window": "Weekend",
            },
        )
        self.assertEqual(batch.status_code, 201)
        batch_id = batch.json()["_id"]

        # 1. Concurrent duplicate quotes by SAME vendor should return [201, 409] (not 500/503)
        async def _concurrent_same_vendor():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                r1, r2 = await asyncio.gather(
                    ac.post(
                        "/api/v1/quotes",
                        headers=v1_hdr,
                        json={
                            "batch_id": batch_id,
                            "price_per_unit": 450,
                            "team_size": 4,
                            "completion_days": 2,
                            "warranty_days": 30,
                        },
                    ),
                    ac.post(
                        "/api/v1/quotes",
                        headers=v1_hdr,
                        json={
                            "batch_id": batch_id,
                            "price_per_unit": 460,
                            "team_size": 4,
                            "completion_days": 2,
                            "warranty_days": 30,
                        },
                    ),
                )
            return sorted([r1.status_code, r2.status_code])

        dup_statuses = self.client.portal.call(_concurrent_same_vendor)
        self.assertEqual(dup_statuses, [201, 409], f"Concurrent duplicate quote statuses: {dup_statuses}")

        # 2. Vendor 2 submits quote -> check vendors_interested atomic increment == 2
        q2_res = self.client.post(
            "/api/v1/quotes",
            headers=v2_hdr,
            json={
                "batch_id": batch_id,
                "price_per_unit": 430,
                "team_size": 5,
                "completion_days": 1,
                "warranty_days": 45,
            },
        )
        self.assertEqual(q2_res.status_code, 201)
        batch_after_quotes = self.client.get(f"/api/v1/batches/{batch_id}", headers=c_hdr).json()
        self.assertEqual(batch_after_quotes["vendors_interested"], 2)

        q1_list = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=v1_hdr).json()
        self.assertEqual(len(q1_list), 1)
        q1_id = q1_list[0]["_id"]
        q2_id = q2_res.json()["_id"]

        # 3. Concurrent accept of two different quotes -> only ONE should return 200, other must reject (400/409)
        async def _concurrent_accept():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as ac:
                r1, r2 = await asyncio.gather(
                    ac.post(f"/api/v1/quotes/{q1_id}/accept", headers=c_hdr),
                    ac.post(f"/api/v1/quotes/{q2_id}/accept", headers=c_hdr),
                )
            return sorted([r1.status_code, r2.status_code])

        acc_statuses = self.client.portal.call(_concurrent_accept)
        self.assertIn(acc_statuses, ([200, 400], [200, 409]), f"Concurrent double-accept statuses: {acc_statuses}")

        # 4. Vendor cannot update quote after batch is finalized (VENDOR_SELECTED)
        self.assertEqual(
            self.client.patch(
                f"/api/v1/quotes/{q1_id}", headers=v1_hdr, json={"price_per_unit": 390}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.client.patch(
                f"/api/v1/quotes/{q2_id}", headers=v2_hdr, json={"price_per_unit": 390}
            ).status_code,
            400,
        )

    def test_05_resident_unit_number_update_syncs_society_membership(self):
        res = self._login("sub-sync-u", "syncu@example.com", "Sync User")
        hdr = {"Authorization": f"Bearer {res['access_token']}"}
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.society_id}/join",
                headers=hdr,
                json={"block": "A", "flat_number": "101"},
            ).status_code,
            201,
        )
        upd = self.client.patch(
            "/api/v1/users/me", headers=hdr, json={"unit_number": "C-505"}
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["unit_number"], "C-505")

        mem = self.client.get("/api/v1/societies/me", headers=hdr).json()[0]
        self.assertEqual(mem["block"], "C")
        self.assertEqual(mem["flat_number"], "505")

    def test_04_large_and_invalid_inputs_and_unimplemented_routes(self):
        res = self._login("sub-edge", "edge@example.com", "Edge User")
        hdr = {"Authorization": f"Bearer {res['access_token']}"}

        # Oversized fields -> 422
        self.assertEqual(
            self.client.patch(
                "/api/v1/users/me", headers=hdr, json={"name": "A" * 200}
            ).status_code,
            422,
        )
        # Booking list is available; slots require a batch ID and reviews are not implemented yet.
        self.assertEqual(self.client.get("/api/v1/bookings", headers=hdr).status_code, 200)
        self.assertEqual(self.client.get("/api/v1/slots", headers=hdr).status_code, 422)
        self.assertEqual(self.client.get("/api/v1/reviews", headers=hdr).status_code, 404)

    def test_06_full_lifecycle_create_to_savings(self):
        coord = self._login("sub-e2e-coord", "e2e-coord@example.com", "E2E Coordinator")
        resident = self._login("sub-e2e-res", "e2e-res@example.com", "E2E Resident")
        vendor = self._login("sub-e2e-vendor", "e2e-vendor@example.com", "E2E Vendor", role="vendor")

        c_hdr = {"Authorization": f"Bearer {coord['access_token']}"}
        r_hdr = {"Authorization": f"Bearer {resident['access_token']}"}
        v_hdr = {"Authorization": f"Bearer {vendor['access_token']}"}

        # Resident & coordinator join society
        for hdr, flat in ((c_hdr, "101"), (r_hdr, "202")):
            join_soc = self.client.post(
                f"/api/v1/societies/{self.society_id}/join",
                headers=hdr,
                json={"block": "A", "flat_number": flat},
            )
            self.assertEqual(join_soc.status_code, 201, join_soc.text)

        # Grant coordinator flag + verify vendor profile with matching category & pincode
        self.assertEqual(
            self.client.patch(
                "/api/v1/users/me",
                headers=v_hdr,
                json={
                    "business_name": "E2E CoolTech",
                    "phone": "9876543210",
                    "city": "Pune",
                    "team_size": 4,
                    "service_categories": ["ac service"],
                    "service_pincodes": ["411045"],
                },
            ).status_code,
            200,
        )

        async def _promote():
            db = connection.get_db()
            await db.society_members.update_one(
                {"society_id": self.society_id, "user_id": coord["user"]["_id"]},
                {"$set": {"is_coordinator": True}},
            )
            await db.users.update_one(
                {"_id": ObjectId(vendor["user"]["_id"])},
                {"$set": {"is_verified": True}},
            )

        self.client.portal.call(_promote)

        # 1. Create batch
        batch_res = self.client.post(
            "/api/v1/batches",
            headers=c_hdr,
            json={
                "service_name": "AC Service",
                "service_template_id": self.template_id,
                "society_id": self.society_id,
                "target_count": 2,
                "expected_rate_range": "450-520",
                "typical_individual_price": "710",
                "join_deadline": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
                "service_window": "Weekend",
            },
        )
        self.assertEqual(batch_res.status_code, 201, batch_res.text)
        batch_id = batch_res.json()["_id"]

        # 2. Resident joins batch with 2 units
        join_res = self.client.post(
            f"/api/v1/batches/{batch_id}/join",
            headers=r_hdr,
            json={"unit_count": 2, "details": "2 Split AC"},
        )
        self.assertEqual(join_res.status_code, 201, join_res.text)

        # Coordinator opens bidding for vendor quotes
        bidding_res = self.client.post(f"/api/v1/batches/{batch_id}/open-bidding", headers=c_hdr)
        self.assertEqual(bidding_res.status_code, 200, bidding_res.text)

        # 3. Vendor discovers opportunity & submits quote (Rs 450/unit)
        opps = self.client.get("/api/v1/batches", headers=v_hdr)
        self.assertEqual(opps.status_code, 200)
        self.assertIn(batch_id, [b["_id"] for b in opps.json()])

        quote_res = self.client.post(
            "/api/v1/quotes",
            headers=v_hdr,
            json={
                "batch_id": batch_id,
                "price_per_unit": 450,
                "team_size": 3,
                "completion_days": 1,
                "warranty_days": 30,
                "notes": "Full servicing + coil wash",
            },
        )
        self.assertEqual(quote_res.status_code, 201, quote_res.text)
        quote_id = quote_res.json()["_id"]

        # 4. Coordinator accepts quote
        accept_res = self.client.post(f"/api/v1/quotes/{quote_id}/accept", headers=c_hdr)
        self.assertEqual(accept_res.status_code, 200, accept_res.text)
        self.assertEqual(accept_res.json()["status"], "ACCEPTED")

        # Vendor creates a service slot
        slot_start = datetime.now(timezone.utc) + timedelta(hours=4)
        slot_res = self.client.post(
            "/api/v1/slots",
            headers=v_hdr,
            json={
                "batch_id": batch_id,
                "starts_at": slot_start.isoformat(),
                "ends_at": (slot_start + timedelta(hours=2)).isoformat(),
                "capacity": 3,
            },
        )
        self.assertEqual(slot_res.status_code, 201, slot_res.text)
        slot_id = slot_res.json()["_id"]

        # 5. Resident confirms booking
        booking_res = self.client.post("/api/v1/bookings", headers=r_hdr, json={"batch_id": batch_id})
        self.assertEqual(booking_res.status_code, 201, booking_res.text)
        booking_id = booking_res.json()["_id"]
        self.assertEqual(booking_res.json()["reference_unit_price_paise"], 71000)

        # 6. Resident schedules service slot
        sched_res = self.client.post(
            f"/api/v1/bookings/{booking_id}/schedule",
            headers=r_hdr,
            json={"slot_id": slot_id},
        )
        self.assertEqual(sched_res.status_code, 200, sched_res.text)
        self.assertEqual(sched_res.json()["status"], "SCHEDULED")

        # 7. Resident generates completion OTP; vendor starts & completes job with OTP
        otp_res = self.client.post(f"/api/v1/bookings/{booking_id}/completion-otp", headers=r_hdr)
        self.assertEqual(otp_res.status_code, 200, otp_res.text)
        otp_code = otp_res.json()["otp"]

        start_res = self.client.post(f"/api/v1/bookings/{booking_id}/start", headers=v_hdr)
        self.assertEqual(start_res.status_code, 200, start_res.text)
        self.assertEqual(start_res.json()["status"], "IN_PROGRESS")

        # 8. Complete booking via OTP
        complete_res = self.client.post(
            f"/api/v1/bookings/{booking_id}/complete",
            headers=v_hdr,
            json={"otp": otp_code},
        )
        self.assertEqual(complete_res.status_code, 200, complete_res.text)
        self.assertEqual(complete_res.json()["status"], "COMPLETED")

        # 9. Resident rates booking
        rate_res = self.client.post(
            f"/api/v1/bookings/{booking_id}/rating",
            headers=r_hdr,
            json={"rating": 5, "tags": ["On time", "Clean work"], "comment": "Smooth full workflow"},
        )
        self.assertEqual(rate_res.status_code, 201, rate_res.text)

        reviews_res = self.client.get(f"/api/v1/reviews/vendor/{vendor['user']['_id']}", headers=r_hdr)
        self.assertEqual(reviews_res.status_code, 200, reviews_res.text)
        self.assertEqual(reviews_res.json()["review_count"], 1)
        self.assertEqual(reviews_res.json()["average_rating"], 5.0)

        # 10. Savings verified across booking, resident, and society
        bk_sav = self.client.get(f"/api/v1/bookings/{booking_id}/savings", headers=r_hdr)
        self.assertEqual(bk_sav.status_code, 200, bk_sav.text)
        self.assertTrue(bk_sav.json()["savings_available"])
        self.assertEqual(bk_sav.json()["savings_paise"], 52000)

        me_sav = self.client.get("/api/v1/savings/me", headers=r_hdr)
        self.assertEqual(me_sav.status_code, 200, me_sav.text)
        self.assertEqual(me_sav.json()["total_savings_paise"], 52000)

        soc_sav = self.client.get("/api/v1/savings/society", headers=r_hdr)
        self.assertEqual(soc_sav.status_code, 200, soc_sav.text)
        self.assertEqual(soc_sav.json()["completed_bookings_count"], 1)
        self.assertEqual(soc_sav.json()["total_savings_paise"], 52000)


if __name__ == "__main__":
    unittest.main(verbosity=2)
