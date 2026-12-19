import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import unittest
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient
from pydantic import ValidationError

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings
from app.database import connection
from app.main import app
from app.schemas.batch import BatchCreate, BatchUpdate


def _google_payload(sub: str, email: str, name: str) -> dict:
    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "name": name,
        "picture": "https://example.com/avatar.png",
        "aud": settings.google_allowed_client_ids_list[0],
        "iss": "https://accounts.google.com",
    }


async def _wipe_test_collections(db) -> None:
    for name in await db.list_collection_names():
        try:
            await db.drop_collection(name)
        except Exception:
            await db[name].delete_many({})


class TestUserToBatchValidation(unittest.TestCase):
    """Offline schema validation tests for user-to-batch models."""

    def test_batch_create_and_update_reject_blank_strings(self):
        future = datetime.now(timezone.utc) + timedelta(days=3)
        with self.assertRaises(ValidationError):
            BatchCreate(
                service_name="   ",
                society_id="soc-1",
                target_count=10,
                expected_rate_range="400-500",
                typical_individual_price="700",
                join_deadline=future,
                service_window="Weekend",
            )
        with self.assertRaises(ValidationError):
            BatchUpdate(service_window="   ")


class TestUserToBatchEndToEndWorkflow(unittest.TestCase):
    """End-to-end User -> Society -> Batch Create -> Join/Leave -> Lifecycle tests against MongoDB."""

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
            await db.society_members.create_index("user_id", unique=True)
            await db.batch_participants.create_index(
                [("batch_id", 1), ("user_id", 1)], unique=True
            )
            s1 = await db.societies.insert_one(
                {
                    "name": "Green Valley Residency",
                    "city": "Pune",
                    "area": "Baner",
                    "pincode": "411045",
                    "active": True,
                }
            )
            s2 = await db.societies.insert_one(
                {
                    "name": "Blue Ridge",
                    "city": "Pune",
                    "area": "Hinjewadi",
                    "pincode": "411057",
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
            return str(s1.inserted_id), str(s2.inserted_id), str(tpl.inserted_id)

        cls.soc1_id, cls.soc2_id, cls.tpl_id = cls.client.portal.call(_setup)

    @classmethod
    def tearDownClass(cls) -> None:
        async def _cleanup():
            await _wipe_test_collections(connection.get_db())

        try:
            cls.client.portal.call(_cleanup)
        finally:
            cls._tc_cm.__exit__(None, None, None)
            settings.MONGODB_DATABASE = cls._original_db_name

    def _login(self, sub: str, email: str, name: str, role: str = "resident") -> dict:
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload(sub, email, name),
        ):
            res = self.client.post(
                "/api/v1/auth/google", json={"id_token": f"tok-{sub}", "role": role}
            )
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def test_01_full_user_to_batch_workflow_and_isolation(self):
        # 1. Register Coordinator + Resident A (Society 1) + Resident B (Society 2)
        coord = self._login("sub-c1", "c1@example.com", "Coord One")
        res_a = self._login("sub-ra", "ra@example.com", "Res A")
        res_b = self._login("sub-rb", "rb@example.com", "Res B")

        c_hdr = {"Authorization": f"Bearer {coord['access_token']}"}
        a_hdr = {"Authorization": f"Bearer {res_a['access_token']}"}
        b_hdr = {"Authorization": f"Bearer {res_b['access_token']}"}

        # Before joining a society, resident sees [] batches
        self.assertEqual(self.client.get("/api/v1/batches", headers=a_hdr).json(), [])

        # Join societies (one active society per resident enforced)
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc1_id}/join",
                headers=c_hdr,
                json={"block": "A", "flat_number": "101"},
            ).status_code,
            201,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc1_id}/join",
                headers=a_hdr,
                json={"block": "B", "flat_number": "402"},
            ).status_code,
            201,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc2_id}/join",
                headers=b_hdr,
                json={"block": "C", "flat_number": "205"},
            ).status_code,
            201,
        )
        # Resident A cannot join a second society (409)
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc2_id}/join",
                headers=a_hdr,
                json={"block": "D", "flat_number": "101"},
            ).status_code,
            409,
        )

        # Promote coordinator in DB
        async def _promote():
            await connection.get_db().society_members.update_one(
                {"society_id": self.soc1_id, "user_id": coord["user"]["_id"]},
                {"$set": {"is_coordinator": True}},
            )

        self.client.portal.call(_promote)

        future_deadline = (datetime.now(timezone.utc) + timedelta(days=3)).isoformat()
        past_deadline = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()

        # Past deadline rejected (422)
        self.assertEqual(
            self.client.post(
                "/api/v1/batches",
                headers=c_hdr,
                json={
                    "service_name": "AC Service",
                    "service_template_id": self.tpl_id,
                    "society_id": self.soc1_id,
                    "target_count": 10,
                    "expected_rate_range": "450-520",
                    "typical_individual_price": "710",
                    "join_deadline": past_deadline,
                    "service_window": "Weekend",
                },
            ).status_code,
            422,
        )

        # Resident A (non-coordinator) cannot create batch (403)
        self.assertEqual(
            self.client.post(
                "/api/v1/batches",
                headers=a_hdr,
                json={
                    "service_name": "AC Service",
                    "society_id": self.soc1_id,
                    "target_count": 10,
                    "expected_rate_range": "450-520",
                    "typical_individual_price": "710",
                    "join_deadline": future_deadline,
                    "service_window": "Weekend",
                },
            ).status_code,
            403,
        )

        # Coordinator creates batch for Society 1
        created = self.client.post(
            "/api/v1/batches",
            headers=c_hdr,
            json={
                "service_name": "AC Service",
                "service_template_id": self.tpl_id,
                "variant_name": "Standard Service",
                "society_id": self.soc1_id,
                "target_count": 10,
                "expected_rate_range": "450-520",
                "typical_individual_price": "710",
                "join_deadline": future_deadline,
                "service_window": "22-24 Sep",
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        batch_id = created.json()["_id"]

        # Cross-society isolation: Resident B (Society 2) cannot list, view, or join Society 1's batch
        self.assertEqual(self.client.get("/api/v1/batches", headers=b_hdr).json(), [])
        self.assertEqual(
            self.client.get(
                "/api/v1/batches", headers=b_hdr, params={"society_id": self.soc1_id}
            ).status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/batches/{batch_id}", headers=b_hdr).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/batches/{batch_id}/join",
                headers=b_hdr,
                json={"unit_count": 2, "details": "2 Split AC"},
            ).status_code,
            403,
        )

        # Resident A joins batch -> counts increment -> duplicate rejected (409)
        join_res = self.client.post(
            f"/api/v1/batches/{batch_id}/join",
            headers=a_hdr,
            json={"unit_count": 2, "details": "2 Split AC"},
        )
        self.assertEqual(join_res.status_code, 201, join_res.text)
        self.assertEqual(join_res.json()["unit_label"], "B-402")
        self.assertEqual(
            self.client.post(
                f"/api/v1/batches/{batch_id}/join",
                headers=a_hdr,
                json={"unit_count": 1, "details": "dup"},
            ).status_code,
            409,
        )

        detail_after_join = self.client.get(f"/api/v1/batches/{batch_id}", headers=a_hdr).json()
        self.assertEqual(detail_after_join["joined_count"], 1)
        self.assertEqual(detail_after_join["total_units"], 2)
        self.assertTrue(detail_after_join["is_joined"])

        # Coordinator sees participant flat label without PII
        parts = self.client.get(f"/api/v1/batches/{batch_id}/participants", headers=c_hdr)
        self.assertEqual(parts.status_code, 200)
        self.assertEqual(parts.json()[0]["unit_label"], "B-402")

        # Resident A leaves batch -> counts decrement
        leave_res = self.client.delete(f"/api/v1/batches/{batch_id}/join", headers=a_hdr)
        self.assertEqual(leave_res.status_code, 200, leave_res.text)
        self.assertEqual(leave_res.json()["joined_count"], 0)
        self.assertEqual(leave_res.json()["total_units"], 0)
        self.assertFalse(leave_res.json()["is_joined"])

        # Coordinator updates deadline/window, opens bidding, then cannot join after bidding opens
        new_deadline = (datetime.now(timezone.utc) + timedelta(days=5)).isoformat()
        upd = self.client.patch(
            f"/api/v1/batches/{batch_id}",
            headers=c_hdr,
            json={"join_deadline": new_deadline, "service_window": "25-27 Sep"},
        )
        self.assertEqual(upd.status_code, 200)
        self.assertEqual(upd.json()["service_window"], "25-27 Sep")

        bidding = self.client.post(f"/api/v1/batches/{batch_id}/open-bidding", headers=c_hdr)
        self.assertEqual(bidding.status_code, 200)
        self.assertEqual(bidding.json()["status"], "BIDDING")

        # Resident cannot join once BIDDING is open
        self.assertEqual(
            self.client.post(
                f"/api/v1/batches/{batch_id}/join",
                headers=a_hdr,
                json={"unit_count": 1, "details": "late"},
            ).status_code,
            400,
        )

        # Coordinator cancels batch -> cannot cancel twice
        cancel = self.client.post(
            f"/api/v1/batches/{batch_id}/cancel",
            headers=c_hdr,
            json={"reason": "Rescheduled"},
        )
        self.assertEqual(cancel.status_code, 200)
        self.assertEqual(cancel.json()["status"], "CANCELLED")
        self.assertEqual(
            self.client.post(f"/api/v1/batches/{batch_id}/cancel", headers=c_hdr).status_code,
            400,
        )

        # Verify audit trail persisted in MongoDB
        async def _count_audit():
            return await connection.get_db().audit_logs.count_documents({"entity_id": batch_id})

        self.assertGreaterEqual(self.client.portal.call(_count_audit), 5)

    def test_02_concurrent_join_prevention_and_persistence_across_restart(self):
        coord = self._login("sub-conc-c", "concc@example.com", "Conc Coord")
        res = self._login("sub-conc-r", "concr@example.com", "Conc Res")
        c_hdr = {"Authorization": f"Bearer {coord['access_token']}"}
        r_hdr = {"Authorization": f"Bearer {res['access_token']}"}

        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc1_id}/join",
                headers=c_hdr,
                json={"block": "E", "flat_number": "101"},
            ).status_code,
            201,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.soc1_id}/join",
                headers=r_hdr,
                json={"block": "F", "flat_number": "202"},
            ).status_code,
            201,
        )

        async def _promote():
            await connection.get_db().society_members.update_one(
                {"society_id": self.soc1_id, "user_id": coord["user"]["_id"]},
                {"$set": {"is_coordinator": True}},
            )

        self.client.portal.call(_promote)

        future_deadline = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
        created = self.client.post(
            "/api/v1/batches",
            headers=c_hdr,
            json={
                "service_name": "Pest Control",
                "society_id": self.soc1_id,
                "target_count": 5,
                "expected_rate_range": "800-1000",
                "typical_individual_price": "1400",
                "join_deadline": future_deadline,
                "service_window": "Next Sunday",
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        batch_id = created.json()["_id"]

        # Fire concurrent duplicate join requests against MongoDB unique index
        import httpx

        async def _fire_concurrent():
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as async_client:
                r1, r2 = await asyncio.gather(
                    async_client.post(
                        f"/api/v1/batches/{batch_id}/join",
                        headers=r_hdr,
                        json={"unit_count": 3, "details": "3BHK"},
                    ),
                    async_client.post(
                        f"/api/v1/batches/{batch_id}/join",
                        headers=r_hdr,
                        json={"unit_count": 3, "details": "3BHK"},
                    ),
                )
            return sorted([r1.status_code, r2.status_code])

        statuses = self.client.portal.call(_fire_concurrent)
        self.assertEqual(statuses, [201, 409])

        # Close and re-open FastAPI app/DB connection to verify persistence after restart
        self.client.portal.call(connection.close_mongo_connection)
        with TestClient(app) as restarted_client:
            fetched = restarted_client.get(f"/api/v1/batches/{batch_id}", headers=r_hdr)
            self.assertEqual(fetched.status_code, 200, fetched.text)
            self.assertEqual(fetched.json()["joined_count"], 1)
            self.assertEqual(fetched.json()["total_units"], 3)
            self.assertTrue(fetched.json()["is_joined"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
