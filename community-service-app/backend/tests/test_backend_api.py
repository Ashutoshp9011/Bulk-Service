import asyncio
from datetime import datetime, timedelta, timezone
import os
import sys
import unittest
from unittest.mock import patch

from bson import ObjectId
from fastapi.testclient import TestClient

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.config import settings
from app.database import connection
from app.main import app


def _make_google_payload(sub: str, email: str, name: str) -> dict:
    aud = settings.google_allowed_client_ids_list[0]
    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "name": name,
        "picture": "https://example.com/avatar.png",
        "aud": aud,
        "iss": "https://accounts.google.com",
    }


async def _wipe_test_collections(db) -> None:
    for name in await db.list_collection_names():
        try:
            await db.drop_collection(name)
        except Exception:
            await db[name].delete_many({})


class TestBackendAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls._original_db_name = settings.MONGODB_DATABASE
        cls.test_db_name = "bulk_service_test"
        settings.MONGODB_DATABASE = cls.test_db_name

        asyncio.run(connection.close_mongo_connection())
        cls._tc_cm = TestClient(app)
        cls.client = cls._tc_cm.__enter__()

        async def _seed_fixtures():
            db = connection.get_db()
            await _wipe_test_collections(db)
            soc_res = await db.societies.insert_one(
                {
                    "name": "Green Valley Residency",
                    "short_name": "Green Valley",
                    "city": "Pune",
                    "area": "Baner",
                    "pincode": "411045",
                    "active": True,
                }
            )
            svc_res = await db.service_templates.insert_one(
                {
                    "name": "AC Service",
                    "icon": "Snowflake",
                    "unit_label": "AC",
                    "variants": [{"name": "Standard Service"}],
                    "resident_fields": [
                        {"name": "split_ac", "type": "counter", "label": "Split AC"}
                    ],
                    "reference_market_price_paise": 71000,
                    "active": True,
                }
            )
            return str(soc_res.inserted_id), str(svc_res.inserted_id)

        cls.society_id, cls.template_id = cls.client.portal.call(_seed_fixtures)

    @classmethod
    def tearDownClass(cls) -> None:
        async def _cleanup():
            db = connection.get_db()
            await _wipe_test_collections(db)

        try:
            cls.client.portal.call(_cleanup)
        finally:
            cls._tc_cm.__exit__(None, None, None)
            settings.MONGODB_DATABASE = cls._original_db_name

    def _login_as(self, sub: str, email: str, name: str, role: str = "resident") -> dict:
        payload = _make_google_payload(sub=sub, email=email, name=name)
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=payload,
        ):
            res = self.client.post(
                "/api/v1/auth/google",
                json={"id_token": f"fake-token-{sub}", "role": role},
            )
        self.assertEqual(res.status_code, 200, res.text)
        return res.json()

    def _promote_user(self, user_id: str, updates: dict) -> None:
        async def _update():
            db = connection.get_db()
            await db.users.update_one({"_id": ObjectId(user_id)}, {"$set": updates})

        self.client.portal.call(_update)

    def test_01_health_endpoint_connected_and_unavailable(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            res.json(),
            {
                "status": "ok",
                "app": settings.APP_NAME,
                "database": "connected",
            },
        )

        with patch("app.main.ping_db", return_value=False):
            unavailable = self.client.get("/health")
        self.assertEqual(unavailable.status_code, 503)
        self.assertEqual(unavailable.json()["database"], "unavailable")

        docs_res = self.client.get("/docs")
        self.assertEqual(docs_res.status_code, 200)
        self.assertIn("text/html", docs_res.headers["content-type"])

        openapi_res = self.client.get("/openapi.json")
        self.assertEqual(openapi_res.status_code, 200)
        paths = openapi_res.json().get("paths", {})
        for expected in (
            "/health",
            "/api/v1/auth/google",
            "/api/v1/auth/refresh",
            "/api/v1/auth/logout",
            "/api/v1/auth/me",
            "/api/v1/users/me",
            "/api/v1/societies",
            "/api/v1/societies/search",
            "/api/v1/societies/{society_id}/join",
            "/api/v1/services",
            "/api/v1/batches",
            "/api/v1/quotes",
            "/api/v1/slots",
            "/api/v1/bookings",
        ):
            self.assertIn(expected, paths)

    def test_02_google_auth_refresh_logout_and_token_validation(self):
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            side_effect=ValueError("bad token"),
        ):
            bad_res = self.client.post(
                "/api/v1/auth/google",
                json={"id_token": "invalid", "role": "resident"},
            )
        self.assertEqual(bad_res.status_code, 401)

        self.assertEqual(self.client.get("/api/v1/auth/me").status_code, 401)

        auth_data = self._login_as(
            sub="google-sub-resident-1",
            email="resident1@example.com",
            name="Resident One",
            role="resident",
        )
        access_token = auth_data["access_token"]
        refresh_token = auth_data["refresh_token"]
        self.assertFalse(auth_data["user"]["is_coordinator"])
        self.assertFalse(auth_data["user"]["is_verified"])

        # Refresh token cannot be used as Bearer access token
        wrong_type = self.client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {refresh_token}"},
        )
        self.assertEqual(wrong_type.status_code, 401)

        me_res = self.client.get(
            "/api/v1/auth/me",
            headers={"Authorization": f"Bearer {access_token}"},
        )
        self.assertEqual(me_res.status_code, 200)
        self.assertEqual(me_res.json()["email"], "resident1@example.com")

        # Refresh rotation works once and revokes old refresh token
        ref_res = self.client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )
        self.assertEqual(ref_res.status_code, 200)
        new_refresh = ref_res.json()["refresh_token"]
        self.assertNotEqual(new_refresh, refresh_token)

        reused_res = self.client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": refresh_token},
        )
        self.assertEqual(reused_res.status_code, 401)

        # Logout revokes active refresh token
        out_res = self.client.post(
            "/api/v1/auth/logout",
            json={"refresh_token": new_refresh},
        )
        self.assertEqual(out_res.status_code, 204)
        after_out = self.client.post(
            "/api/v1/auth/refresh",
            json={"refresh_token": new_refresh},
        )
        self.assertEqual(after_out.status_code, 401)

    def test_03_user_profile_and_privilege_escalation_blocked(self):
        auth_data = self._login_as(
            sub="google-sub-resident-profile",
            email="profile@example.com",
            name="Profile User",
            role="resident",
        )
        headers = {"Authorization": f"Bearer {auth_data['access_token']}"}

        get_res = self.client.get("/api/v1/users/me", headers=headers)
        self.assertEqual(get_res.status_code, 200)

        patch_res = self.client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={
                "name": "Updated Name",
                "is_coordinator": True,
                "is_verified": True,
                "role": "vendor",
            },
        )
        self.assertEqual(patch_res.status_code, 200)
        body = patch_res.json()
        self.assertEqual(body["name"], "Updated Name")
        self.assertFalse(body["is_coordinator"])
        self.assertFalse(body["is_verified"])
        self.assertEqual(body["role"], "resident")

    def test_04_societies_and_services_endpoints(self):
        list_res = self.client.get("/api/v1/societies")
        self.assertEqual(list_res.status_code, 200)
        self.assertGreaterEqual(len(list_res.json()), 1)

        search_res = self.client.get("/api/v1/societies/search", params={"q": "Green"})
        self.assertEqual(search_res.status_code, 200)
        self.assertEqual(search_res.json()[0]["name"], "Green Valley Residency")

        self.assertEqual(self.client.get("/api/v1/societies/not-an-oid").status_code, 400)
        self.assertEqual(self.client.get(f"/api/v1/societies/{ObjectId()}").status_code, 404)

        svc_list = self.client.get("/api/v1/services")
        self.assertEqual(svc_list.status_code, 200)
        self.assertEqual(svc_list.json()[0]["name"], "AC Service")
        self.assertEqual(
            self.client.get(f"/api/v1/services/{self.template_id}").status_code, 200
        )
        self.assertEqual(self.client.get("/api/v1/services/bad-id").status_code, 400)

        res_auth = self._login_as(
            sub="google-sub-joiner",
            email="joiner@example.com",
            name="Society Joiner",
            role="resident",
        )
        res_headers = {"Authorization": f"Bearer {res_auth['access_token']}"}
        join_res = self.client.post(
            f"/api/v1/societies/{self.society_id}/join",
            headers=res_headers,
            json={"block": "A", "flat_number": "402"},
        )
        self.assertEqual(join_res.status_code, 201)
        self.assertFalse(join_res.json()["is_coordinator"])

        dup_join = self.client.post(
            f"/api/v1/societies/{self.society_id}/join",
            headers=res_headers,
            json={"block": "A", "flat_number": "402"},
        )
        self.assertEqual(dup_join.status_code, 409)

        my_soc = self.client.get("/api/v1/societies/me", headers=res_headers)
        self.assertEqual(my_soc.status_code, 200)
        self.assertEqual(len(my_soc.json()), 1)

        ven_auth = self._login_as(
            sub="google-sub-vendor-soc",
            email="vendor-soc@example.com",
            name="Vendor Soc",
            role="vendor",
        )
        ven_join = self.client.post(
            f"/api/v1/societies/{self.society_id}/join",
            headers={"Authorization": f"Bearer {ven_auth['access_token']}"},
            json={"block": "B", "flat_number": "101"},
        )
        self.assertEqual(ven_join.status_code, 403)

    def test_05_batches_and_quotes_rbac_and_lifecycle(self):
        coord_auth = self._login_as(
            sub="google-sub-coord",
            email="coord@example.com",
            name="Coordinator User",
            role="resident",
        )
        coord_id = coord_auth["user"]["_id"]
        coord_headers = {"Authorization": f"Bearer {coord_auth['access_token']}"}

        res_auth = self._login_as(
            sub="google-sub-res-batch",
            email="res-batch@example.com",
            name="Resident Batch",
            role="resident",
        )
        res_headers = {"Authorization": f"Bearer {res_auth['access_token']}"}

        unverified_vendor_auth = self._login_as(
            sub="google-sub-ven-unverified",
            email="ven-unverified@example.com",
            name="Unverified Vendor",
            role="vendor",
        )
        unverified_headers = {
            "Authorization": f"Bearer {unverified_vendor_auth['access_token']}"
        }

        verified_vendor_auth = self._login_as(
            sub="google-sub-ven-verified",
            email="ven-verified@example.com",
            name="Verified Vendor",
            role="vendor",
        )
        verified_vendor_id = verified_vendor_auth["user"]["_id"]
        verified_headers = {
            "Authorization": f"Bearer {verified_vendor_auth['access_token']}"
        }

        batch_payload = {
            "service_name": "AC Service",
            "society_id": self.society_id,
            "target_count": 20,
            "expected_rate_range": "350-450",
            "typical_individual_price": "710",
            "join_deadline": (datetime.now(timezone.utc) + timedelta(days=2)).isoformat(),
            "service_window": "This Weekend",
            "coordinator_id": "spoofed-coordinator-id",
        }

        self.assertEqual(
            self.client.post("/api/v1/batches", headers=res_headers, json=batch_payload).status_code,
            403,
        )

        coordinator_join = self.client.post(
            f"/api/v1/societies/{self.society_id}/join",
            headers=coord_headers,
            json={"block": "A", "flat_number": "101"},
        )
        self.assertEqual(coordinator_join.status_code, 201)

        async def _promote_membership():
            await connection.get_db().society_members.update_one(
                {"society_id": self.society_id, "user_id": coord_id},
                {"$set": {"is_coordinator": True}},
            )

        self.client.portal.call(_promote_membership)
        self._promote_user(verified_vendor_id, {"is_verified": True})
        self.assertEqual(
            self.client.post(
                f"/api/v1/societies/{self.society_id}/join",
                headers=res_headers,
                json={"block": "A", "flat_number": "102"},
            ).status_code,
            201,
        )

        bad_batch = dict(batch_payload, target_count=0)
        self.assertEqual(
            self.client.post("/api/v1/batches", headers=coord_headers, json=bad_batch).status_code,
            422,
        )

        batch_res = self.client.post(
            "/api/v1/batches", headers=coord_headers, json=batch_payload
        )
        self.assertEqual(batch_res.status_code, 201, batch_res.text)
        batch = batch_res.json()
        batch_id = batch["_id"]
        self.assertEqual(batch["coordinator_id"], coord_id)
        self.assertEqual(batch["status"], "COLLECTING")

        join_res = self.client.post(
            f"/api/v1/batches/{batch_id}/join",
            headers=res_headers,
            json={"unit_count": 2, "details": "2 Split ACs"},
        )
        self.assertEqual(join_res.status_code, 201, join_res.text)
        self.assertEqual(
            self.client.post(
                f"/api/v1/batches/{batch_id}/join",
                headers=res_headers,
                json={"unit_count": 1, "details": "again"},
            ).status_code,
            409,
        )

        self.assertEqual(
            self.client.get(
                f"/api/v1/batches/{batch_id}/participants", headers=res_headers
            ).status_code,
            403,
        )
        part_res = self.client.get(
            f"/api/v1/batches/{batch_id}/participants", headers=coord_headers
        )
        self.assertEqual(part_res.status_code, 200)
        self.assertEqual(len(part_res.json()), 1)

        quote_payload = {
            "batch_id": batch_id,
            "vendor_id": "spoofed-vendor-id",
            "price_per_unit": 400.0,
            "team_size": 4,
            "completion_days": 2,
            "warranty_days": 30,
        }

        self.assertEqual(
            self.client.post("/api/v1/quotes", headers=res_headers, json=quote_payload).status_code,
            403,
        )
        self.assertEqual(
            self.client.post(
                "/api/v1/quotes", headers=unverified_headers, json=quote_payload
            ).status_code,
            403,
        )

        q_res = self.client.post(
            "/api/v1/quotes", headers=verified_headers, json=quote_payload
        )
        self.assertEqual(q_res.status_code, 201, q_res.text)
        quote_id = q_res.json()["_id"]
        self.assertEqual(q_res.json()["vendor_id"], verified_vendor_id)

        rev_res = self.client.post(
            f"/api/v1/quotes/{quote_id}/revise",
            headers=coord_headers,
            json={"message": "Can you do 380 for 20+ units?"},
        )
        self.assertEqual(rev_res.status_code, 200)
        self.assertEqual(rev_res.json()["status"], "REVISION_REQUESTED")

        upd_res = self.client.patch(
            f"/api/v1/quotes/{quote_id}",
            headers=verified_headers,
            json={"price_per_unit": 380.0},
        )
        self.assertEqual(upd_res.status_code, 200)
        self.assertEqual(upd_res.json()["price_per_unit"], 380.0)
        self.assertEqual(upd_res.json()["status"], "PENDING")

        self.assertEqual(
            self.client.post(
                f"/api/v1/quotes/{quote_id}/accept", headers=res_headers
            ).status_code,
            403,
        )

        acc_res = self.client.post(
            f"/api/v1/quotes/{quote_id}/accept", headers=coord_headers
        )
        self.assertEqual(acc_res.status_code, 200)
        self.assertEqual(acc_res.json()["status"], "ACCEPTED")

        updated_batch = self.client.get(
            f"/api/v1/batches/{batch_id}", headers=coord_headers
        ).json()
        self.assertEqual(updated_batch["status"], "VENDOR_SELECTED")
        self.assertEqual(updated_batch["selected_vendor_id"], verified_vendor_id)
        self.assertEqual(updated_batch["selected_quote_id"], quote_id)


if __name__ == "__main__":
    unittest.main(verbosity=2)
