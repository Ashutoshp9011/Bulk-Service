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
from pymongo.errors import PyMongoError

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings, validate_runtime_security_settings
from app.database import connection
from app.database.indexes import INDEX_SPECS, IndexSpec, ensure_indexes
from app.main import app, lifespan
from app.security.jwt import create_access_token
from app.security.rate_limit import classify_rate_limit, rate_limiter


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
            for name in ("users", "societies", "society_members", "batches", "vendor_quotes"):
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

    def test_05_startup_indexes_idempotent_ixscan_and_safe_failure(self):
        async def _verify_indexes_and_plans():
            db = connection.get_db()
            first = await ensure_indexes(db)
            second = await ensure_indexes(db)
            self.assertEqual(second["created"], [])
            self.assertEqual(second["conflicts"], [])
            self.assertEqual(len(second["existing"]), len(INDEX_SPECS))

            vq_info = await db.vendor_quotes.index_information()
            vq_keys = [list(v["key"]) for v in vq_info.values()]
            self.assertIn([("batch_id", 1), ("vendor_id", 1)], vq_keys)
            self.assertIn([("vendor_id", 1), ("updated_at", -1)], vq_keys)

            batch_info = await db.batches.index_information()
            batch_keys = [list(v["key"]) for v in batch_info.values()]
            self.assertIn([("selected_vendor_id", 1)], batch_keys)
            self.assertIn([("society_id", 1), ("status", 1)], batch_keys)

            sess_info = await db.sessions.index_information()
            sess_keys = [list(v["key"]) for v in sess_info.values()]
            self.assertIn([("user_id", 1)], sess_keys)
            self.assertIn([("token_hash", 1)], sess_keys)

            # Verify Atlas query planner chooses IXSCAN instead of COLLSCAN
            vq_explain = await db.command(
                "explain",
                {
                    "find": "vendor_quotes",
                    "filter": {"vendor_id": "v1"},
                    "sort": {"updated_at": -1},
                },
                verbosity="executionStats",
            )
            batch_explain = await db.command(
                "explain",
                {"find": "batches", "filter": {"selected_vendor_id": "v1"}},
                verbosity="executionStats",
            )
            sess_explain = await db.command(
                "explain",
                {"find": "sessions", "filter": {"user_id": "u1"}},
                verbosity="executionStats",
            )
            return first, vq_explain, batch_explain, sess_explain

        def _extract_stages(plan_node):
            stages = []
            if isinstance(plan_node, dict):
                if "stage" in plan_node:
                    stages.append(plan_node["stage"])
                for child_key in ("inputStage", "winningPlan", "queryPlanner"):
                    if child_key in plan_node:
                        stages.extend(_extract_stages(plan_node[child_key]))
                for child in plan_node.get("inputStages", []):
                    stages.extend(_extract_stages(child))
            return stages

        _first, vq_ex, batch_ex, sess_ex = self.client.portal.call(_verify_indexes_and_plans)
        for label, ex in (
            ("vendor_quotes", vq_ex),
            ("batches", batch_ex),
            ("sessions", sess_ex),
        ):
            stages = _extract_stages(ex)
            self.assertIn("IXSCAN", stages, f"Expected IXSCAN for {label}, got {stages}")
            self.assertNotIn("COLLSCAN", stages, f"Unexpected COLLSCAN for {label}")

        # Verify idempotency when an index already exists with differing options (no overwrite crash)
        async def _verify_conflict_and_lifespan_safety():
            db = connection.get_db()
            conflicting = await ensure_indexes(
                db,
                specs=[
                    IndexSpec(
                        collection="sessions",
                        keys=(("user_id", 1),),
                        unique=True,
                        purpose="Conflicting unique option test",
                    )
                ],
            )
            self.assertEqual(conflicting["created"], [])
            self.assertEqual(len(conflicting["conflicts"]), 1)

            # Lifespan startup survives ensure_indexes database errors safely on same loop
            with (
                patch(
                    "app.main.ensure_indexes",
                    side_effect=PyMongoError("simulated index setup failure"),
                ),
                patch("app.main.close_mongo_connection", return_value=None),
            ):
                async with lifespan(app):
                    pass

        self.client.portal.call(_verify_conflict_and_lifespan_safety)

    def test_06_quote_privacy_and_post_selection_access(self):
        async def _seed():
            db = connection.get_db()
            for name in ("users", "societies", "society_members", "batches", "vendor_quotes"):
                await db[name].delete_many({})
            now = datetime.now(timezone.utc)
            soc1 = await db.societies.insert_one(
                {"name": "Green Valley", "city": "Pune", "area": "Baner", "pincode": "411045", "active": True}
            )
            soc2 = await db.societies.insert_one(
                {"name": "Other Heights", "city": "Pune", "area": "Wakad", "pincode": "411057", "active": True}
            )
            coord = await db.users.insert_one(
                {"email": "coord_priv@example.com", "name": "Coord", "role": "resident", "is_coordinator": True, "society_id": str(soc1.inserted_id), "status": "active"}
            )
            res1 = await db.users.insert_one(
                {"email": "res1_priv@example.com", "name": "Res1", "role": "resident", "is_coordinator": False, "society_id": str(soc1.inserted_id), "status": "active"}
            )
            res2 = await db.users.insert_one(
                {"email": "res2_priv@example.com", "name": "Res2", "role": "resident", "is_coordinator": False, "society_id": str(soc2.inserted_id), "status": "active"}
            )
            await db.society_members.insert_many(
                [
                    {
                        "society_id": str(soc1.inserted_id),
                        "user_id": str(coord.inserted_id),
                        "block": "A",
                        "flat_number": "101",
                        "is_coordinator": True,
                    },
                    {
                        "society_id": str(soc1.inserted_id),
                        "user_id": str(res1.inserted_id),
                        "block": "A",
                        "flat_number": "102",
                        "is_coordinator": False,
                    },
                    {
                        "society_id": str(soc2.inserted_id),
                        "user_id": str(res2.inserted_id),
                        "block": "B",
                        "flat_number": "201",
                        "is_coordinator": False,
                    },
                ]
            )
            v1 = await db.users.insert_one(
                {"email": "v1_priv@example.com", "name": "Vendor1", "role": "vendor", "is_verified": True, "status": "active"}
            )
            v2 = await db.users.insert_one(
                {"email": "v2_priv@example.com", "name": "Vendor2", "role": "vendor", "is_verified": True, "status": "active"}
            )
            batch = await db.batches.insert_one(
                {
                    "service_name": "AC Service",
                    "society_id": str(soc1.inserted_id),
                    "target_count": 10,
                    "expected_rate_range": "400-500",
                    "typical_individual_price": "700",
                    "join_deadline": now + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(coord.inserted_id),
                    "status": "BIDDING",
                    "joined_count": 5,
                    "total_units": 5,
                    "vendors_interested": 2,
                    "created_at": now,
                }
            )
            q1 = await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(batch.inserted_id),
                    "vendor_id": str(v1.inserted_id),
                    "price_per_unit": 410.0,
                    "team_size": 3,
                    "completion_days": 1,
                    "warranty_days": 30,
                    "status": "PENDING",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(batch.inserted_id),
                    "vendor_id": str(v2.inserted_id),
                    "price_per_unit": 440.0,
                    "team_size": 2,
                    "completion_days": 2,
                    "warranty_days": 15,
                    "status": "PENDING",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            return (
                str(batch.inserted_id),
                str(q1.inserted_id),
                str(coord.inserted_id),
                str(res1.inserted_id),
                str(res2.inserted_id),
                str(v1.inserted_id),
            )

        async def _cleanup():
            db = connection.get_db()
            for name in ("users", "societies", "society_members", "batches", "vendor_quotes", "audit_logs"):
                await db[name].delete_many({})

        batch_id, q1_id, coord_id, res1_id, res2_id, v1_id = self.client.portal.call(_seed)
        try:
            coord_hdr = {"Authorization": f"Bearer {create_access_token(coord_id)}"}
            res1_hdr = {"Authorization": f"Bearer {create_access_token(res1_id)}"}
            res2_hdr = {"Authorization": f"Bearer {create_access_token(res2_id)}"}
            v1_hdr = {"Authorization": f"Bearer {create_access_token(v1_id)}"}

            # Pre-selection: non-coordinator same-society resident and other-society resident are blocked
            pre_res1 = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=res1_hdr)
            self.assertEqual(pre_res1.status_code, 403)
            pre_res2 = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=res2_hdr)
            self.assertEqual(pre_res2.status_code, 403)

            # Vendor sees only own quote; coordinator sees both quotes
            v1_list = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=v1_hdr)
            self.assertEqual(v1_list.status_code, 200)
            self.assertEqual(len(v1_list.json()), 1)
            self.assertEqual(v1_list.json()[0]["vendor_id"], v1_id)

            coord_list = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=coord_hdr)
            self.assertEqual(coord_list.status_code, 200)
            self.assertEqual(len(coord_list.json()), 2)

            # Coordinator accepts q1 -> post-selection resident sees ONLY winning quote q1
            accept_res = self.client.post(f"/api/v1/quotes/{q1_id}/accept", headers=coord_hdr)
            self.assertEqual(accept_res.status_code, 200)

            post_res1 = self.client.get(f"/api/v1/quotes/batch/{batch_id}", headers=res1_hdr)
            self.assertEqual(post_res1.status_code, 200)
            self.assertEqual(len(post_res1.json()), 1)
            self.assertEqual(post_res1.json()[0]["_id"], q1_id)
            self.assertEqual(post_res1.json()[0]["status"], "ACCEPTED")
        finally:
            self.client.portal.call(_cleanup)

    def test_07_production_security_validation_and_cors(self):
        with self.assertRaises(ValueError) as weak_ctx:
            validate_runtime_security_settings(
                environment="production",
                jwt_secret="change_this_to_a_long_random_secret",
                cors_origins=["https://app.example.com"],
            )
        self.assertNotIn("change_this_to_a_long_random_secret", str(weak_ctx.exception))

        with self.assertRaises(ValueError):
            validate_runtime_security_settings(
                environment="production",
                jwt_secret="short-secret",
                cors_origins=["https://app.example.com"],
            )

        with self.assertRaises(ValueError):
            validate_runtime_security_settings(
                environment="production",
                jwt_secret="a" * 40,
                cors_origins=["*"],
                google_client_ids=["123456789-test.apps.googleusercontent.com"],
            )

        with self.assertRaises(ValueError):
            validate_runtime_security_settings(
                environment="production",
                jwt_secret="a" * 40,
                cors_origins=["https://app.example.com"],
                google_client_ids=["mock-client-id.apps.googleusercontent.com"],
            )

        # Development allows flexible local secrets; production passes with strong config
        validate_runtime_security_settings("development", "short", ["http://localhost:8081"])
        validate_runtime_security_settings(
            "production",
            "a" * 40,
            ["https://app.example.com"],
            google_client_ids=["123456789-real.apps.googleusercontent.com"],
        )

        auth_tier = classify_rate_limit(
            "POST",
            "/api/v1/auth/logout-all",
            auth_limit=15,
            write_limit=60,
            read_limit=120,
        )
        self.assertEqual(auth_tier, ("auth", 15))

        allowed_origin = settings.cors_origins_list[0]
        preflight_ok = self.client.options(
            "/api/v1/services",
            headers={
                "Origin": allowed_origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Authorization,Content-Type",
            },
        )
        self.assertEqual(preflight_ok.status_code, 200)
        self.assertEqual(preflight_ok.headers.get("access-control-allow-origin"), allowed_origin)
        self.assertNotEqual(preflight_ok.headers.get("access-control-allow-methods"), "*")

        preflight_bad = self.client.options(
            "/api/v1/services",
            headers={
                "Origin": "https://evil.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        self.assertIsNone(preflight_bad.headers.get("access-control-allow-origin"))

    def test_08_batch_access_requires_live_membership_in_batch_society(self):
        async def _seed():
            db = connection.get_db()
            for name in (
                "users",
                "societies",
                "society_members",
                "batches",
                "batch_participants",
                "vendor_quotes",
            ):
                await db[name].delete_many({})
            now = datetime.now(timezone.utc)
            society_a = await db.societies.insert_one(
                {"name": "Society A", "city": "Pune", "active": True}
            )
            society_b = await db.societies.insert_one(
                {"name": "Society B", "city": "Pune", "active": True}
            )
            stale_user = await db.users.insert_one(
                {
                    "email": "stale-coordinator@example.com",
                    "name": "Stale Coordinator",
                    "role": "resident",
                    "society_id": str(society_a.inserted_id),
                    "is_coordinator": True,
                    "status": "active",
                }
            )
            other_coordinator = await db.users.insert_one(
                {
                    "email": "other-coordinator@example.com",
                    "name": "Other Coordinator",
                    "role": "resident",
                    "society_id": str(society_b.inserted_id),
                    "is_coordinator": True,
                    "status": "active",
                }
            )
            await db.society_members.insert_one(
                {
                    "society_id": str(society_b.inserted_id),
                    "user_id": str(other_coordinator.inserted_id),
                    "block": "B",
                    "flat_number": "201",
                    "is_coordinator": True,
                }
            )
            batch = await db.batches.insert_one(
                {
                    "service_name": "AC Service",
                    "society_id": str(society_a.inserted_id),
                    "target_count": 10,
                    "expected_rate_range": "400-500",
                    "typical_individual_price": "700",
                    "join_deadline": now + timedelta(days=3),
                    "service_window": "Weekend",
                    "coordinator_id": str(other_coordinator.inserted_id),
                    "status": "BIDDING",
                    "joined_count": 0,
                    "total_units": 0,
                    "vendors_interested": 1,
                    "created_at": now,
                }
            )
            vendor = await db.users.insert_one(
                {
                    "email": "vendor-scope@example.com",
                    "name": "Vendor",
                    "role": "vendor",
                    "is_verified": True,
                    "status": "active",
                }
            )
            quote = await db.vendor_quotes.insert_one(
                {
                    "batch_id": str(batch.inserted_id),
                    "vendor_id": str(vendor.inserted_id),
                    "price_per_unit": 400,
                    "team_size": 2,
                    "completion_days": 1,
                    "warranty_days": 30,
                    "status": "PENDING",
                    "created_at": now,
                    "updated_at": now,
                }
            )
            return (
                str(society_a.inserted_id),
                str(batch.inserted_id),
                str(quote.inserted_id),
                str(stale_user.inserted_id),
                str(other_coordinator.inserted_id),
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
                "audit_logs",
            ):
                await db[name].delete_many({})

        society_a_id, batch_id, quote_id, stale_id, other_coord_id = (
            self.client.portal.call(_seed)
        )
        try:
            stale_headers = {
                "Authorization": f"Bearer {create_access_token(stale_id)}"
            }
            other_coord_headers = {
                "Authorization": f"Bearer {create_access_token(other_coord_id)}"
            }

            stale_me = self.client.get("/api/v1/auth/me", headers=stale_headers)
            self.assertEqual(stale_me.status_code, 200)
            self.assertFalse(stale_me.json()["is_coordinator"])
            self.assertIsNone(stale_me.json()["society_id"])
            self.assertEqual(self.client.get("/api/v1/batches", headers=stale_headers).json(), [])
            self.assertEqual(
                self.client.get(f"/api/v1/batches/{batch_id}", headers=stale_headers).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/batches/{batch_id}/join",
                    headers=stale_headers,
                    json={"unit_count": 1, "details": "one unit"},
                ).status_code,
                403,
            )

            # A coordinator in society B cannot use a batch's coordinator_id to access society A.
            self.assertEqual(
                self.client.get(
                    f"/api/v1/batches/{batch_id}/participants",
                    headers=other_coord_headers,
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.patch(
                    f"/api/v1/batches/{batch_id}",
                    headers=other_coord_headers,
                    json={"service_window": "Next weekend"},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/batches/{batch_id}/open-bidding",
                    headers=other_coord_headers,
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/batches/{batch_id}/cancel",
                    headers=other_coord_headers,
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.get(
                    f"/api/v1/quotes/batch/{batch_id}",
                    headers=other_coord_headers,
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/quotes/{quote_id}/revise",
                    headers=other_coord_headers,
                    json={"message": "Please revise"},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    f"/api/v1/quotes/{quote_id}/accept",
                    headers=other_coord_headers,
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.post(
                    "/api/v1/batches",
                    headers=other_coord_headers,
                    json={
                        "service_name": "AC Service",
                        "society_id": society_a_id,
                        "target_count": 10,
                        "expected_rate_range": "400-500",
                        "typical_individual_price": "700",
                        "join_deadline": (datetime.now(timezone.utc) + timedelta(days=3)).isoformat(),
                        "service_window": "Weekend",
                    },
                ).status_code,
                403,
            )
        finally:
            self.client.portal.call(_cleanup)
