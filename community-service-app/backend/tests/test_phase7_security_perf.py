import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import time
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
from app.security.jwt import create_access_token
from app.security.rate_limit import rate_limiter


class TestPhase7SecurityAndPerf(unittest.TestCase):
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

    def test_01_auth_rate_limit_blocks_brute_force_and_ignores_spoofed_xff(self):
        limit = settings.RATE_LIMIT_AUTH_MAX_REQUESTS
        total_requests = limit + 5
        statuses: list[int] = []
        last_429 = None

        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            side_effect=ValueError("invalid token"),
        ):
            for idx in range(total_requests):
                res = self.client.post(
                    "/api/v1/auth/google",
                    json={"id_token": "invalid-token"},
                    headers={"X-Forwarded-For": f"203.0.113.{idx + 1}"},
                )
                statuses.append(res.status_code)
                if res.status_code == 429:
                    last_429 = res

        self.assertEqual(statuses.count(401), limit)
        self.assertEqual(statuses.count(429), 5)
        self.assertIsNotNone(last_429)
        self.assertGreaterEqual(int(last_429.headers["Retry-After"]), 1)
        self.assertEqual(last_429.headers["X-RateLimit-Limit"], str(limit))
        self.assertEqual(last_429.headers["X-RateLimit-Remaining"], "0")

    def test_02_health_endpoint_is_exempt_from_rate_limit(self):
        for _ in range(25):
            res = self.client.get("/health")
            self.assertNotEqual(res.status_code, 429)

    def test_03_google_verification_does_not_block_event_loop(self):
        def slow_sync_verify(*_args, **_kwargs):
            time.sleep(0.35)
            raise ValueError("simulated slow invalid token")

        async def _run_concurrent_check() -> tuple[int, int, float, float]:
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport, base_url="http://testserver"
            ) as ac:

                async def call_google():
                    t0 = time.perf_counter()
                    r = await ac.post("/api/v1/auth/google", json={"id_token": "x"})
                    return r.status_code, (time.perf_counter() - t0) * 1000

                async def call_services():
                    await asyncio.sleep(0.03)
                    t0 = time.perf_counter()
                    r = await ac.get("/api/v1/services")
                    return r.status_code, (time.perf_counter() - t0) * 1000

                with patch(
                    "app.api.routers.auth.id_token.verify_oauth2_token",
                    side_effect=slow_sync_verify,
                ):
                    (g_code, g_ms), (s_code, s_ms) = await asyncio.gather(
                        call_google(), call_services()
                    )
                return g_code, s_code, g_ms, s_ms

        g_code, s_code, g_ms, s_ms = self.client.portal.call(_run_concurrent_check)
        self.assertEqual(g_code, 401)
        self.assertEqual(s_code, 200)
        self.assertGreaterEqual(g_ms, 300.0)
        # Before Fix #1, /services was delayed by the sync 250ms+ sleep (>350ms total);
        # after offloading to a worker thread, /services completes without blocking.
        self.assertLess(s_ms, g_ms * 0.75)

    def test_04_quotes_me_rbac_isolation_and_pagination(self):
        async def _seed():
            db = connection.get_db()
            for name in ("users", "societies", "batches", "vendor_quotes"):
                await db[name].delete_many({})
            now = datetime.now(timezone.utc)
            soc = await db.societies.insert_one(
                {"name": "Green Valley", "city": "Pune", "area": "Baner", "pincode": "411045", "active": True}
            )
            res_u = await db.users.insert_one(
                {"email": "res7@example.com", "name": "Res", "role": "resident", "status": "active", "society_id": str(soc.inserted_id)}
            )
            unv_u = await db.users.insert_one(
                {"email": "unv7@example.com", "name": "Unv", "role": "vendor", "is_verified": False, "status": "active"}
            )
            v1_u = await db.users.insert_one(
                {"email": "v1_7@example.com", "name": "Vendor 1", "role": "vendor", "is_verified": True, "status": "active"}
            )
            v2_u = await db.users.insert_one(
                {"email": "v2_7@example.com", "name": "Vendor 2", "role": "vendor", "is_verified": True, "status": "active"}
            )

            batch_ids = []
            for idx in range(3):
                b = await db.batches.insert_one(
                    {
                        "service_name": f"AC Service {idx}",
                        "society_id": str(soc.inserted_id),
                        "target_count": 20,
                        "expected_rate_range": "400-500",
                        "typical_individual_price": "700",
                        "join_deadline": now + timedelta(days=3),
                        "service_window": "Weekend",
                        "coordinator_id": str(res_u.inserted_id),
                        "status": "BIDDING",
                        "joined_count": 5,
                        "total_units": 5,
                        "vendors_interested": 1,
                        "created_at": now,
                    }
                )
                batch_ids.append(str(b.inserted_id))

            await db.vendor_quotes.insert_many(
                [
                    {
                        "batch_id": batch_ids[0],
                        "vendor_id": str(v1_u.inserted_id),
                        "price_per_unit": 420.0,
                        "team_size": 3,
                        "completion_days": 1,
                        "warranty_days": 30,
                        "status": "PENDING",
                        "created_at": now,
                        "updated_at": now + timedelta(seconds=1),
                    },
                    {
                        "batch_id": batch_ids[1],
                        "vendor_id": str(v1_u.inserted_id),
                        "price_per_unit": 450.0,
                        "team_size": 4,
                        "completion_days": 2,
                        "warranty_days": 30,
                        "status": "REVISION_REQUESTED",
                        "created_at": now,
                        "updated_at": now + timedelta(seconds=2),
                    },
                    {
                        "batch_id": batch_ids[2],
                        "vendor_id": str(v1_u.inserted_id),
                        "price_per_unit": 480.0,
                        "team_size": 2,
                        "completion_days": 1,
                        "warranty_days": 15,
                        "status": "ACCEPTED",
                        "created_at": now,
                        "updated_at": now + timedelta(seconds=3),
                    },
                    {
                        "batch_id": batch_ids[0],
                        "vendor_id": str(v2_u.inserted_id),
                        "price_per_unit": 399.0,
                        "team_size": 2,
                        "completion_days": 1,
                        "warranty_days": 15,
                        "status": "PENDING",
                        "created_at": now,
                        "updated_at": now + timedelta(seconds=4),
                    },
                ]
            )
            return str(res_u.inserted_id), str(unv_u.inserted_id), str(v1_u.inserted_id)

        async def _cleanup():
            db = connection.get_db()
            for name in ("users", "societies", "batches", "vendor_quotes"):
                await db[name].delete_many({})

        res_id, unv_id, v1_id = self.client.portal.call(_seed)
        try:
            self.assertEqual(self.client.get("/api/v1/quotes/me").status_code, 401)
            self.assertEqual(
                self.client.get(
                    "/api/v1/quotes/me",
                    headers={"Authorization": f"Bearer {create_access_token(res_id)}"},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.get(
                    "/api/v1/quotes/me",
                    headers={"Authorization": f"Bearer {create_access_token(unv_id)}"},
                ).status_code,
                403,
            )

            v1_headers = {"Authorization": f"Bearer {create_access_token(v1_id)}"}
            page1 = self.client.get("/api/v1/quotes/me?skip=0&limit=2", headers=v1_headers)
            self.assertEqual(page1.status_code, 200, page1.text)
            body1 = page1.json()
            self.assertEqual(body1["total"], 3)
            self.assertEqual(body1["skip"], 0)
            self.assertEqual(body1["limit"], 2)
            self.assertTrue(body1["has_more"])
            self.assertEqual(len(body1["items"]), 2)
            self.assertTrue(all(item["quote"]["vendor_id"] == v1_id for item in body1["items"]))
            self.assertIsNotNone(body1["items"][0]["batch"])

            page2 = self.client.get("/api/v1/quotes/me?skip=2&limit=2", headers=v1_headers)
            self.assertEqual(page2.status_code, 200, page2.text)
            body2 = page2.json()
            self.assertEqual(body2["total"], 3)
            self.assertFalse(body2["has_more"])
            self.assertEqual(len(body2["items"]), 1)

            filtered = self.client.get(
                "/api/v1/quotes/me?status=ACCEPTED", headers=v1_headers
            )
            self.assertEqual(filtered.status_code, 200, filtered.text)
            self.assertEqual(filtered.json()["total"], 1)
            self.assertEqual(filtered.json()["items"][0]["quote"]["status"], "ACCEPTED")
        finally:
            self.client.portal.call(_cleanup)
