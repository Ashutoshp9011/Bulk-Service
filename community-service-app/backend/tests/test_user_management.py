import asyncio
import os
import sys
import unittest
from unittest.mock import patch

from bson import ObjectId
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_ROOT not in sys.path:
    sys.path.insert(0, BACKEND_ROOT)

from app.api.deps import (
    require_coordinator,
    require_resident,
    require_vendor,
    require_verified_vendor,
)
from app.api.routers.auth import RefreshTokenRequest, refresh_access_token
from app.config import settings
from app.database import connection
from app.main import app
from app.repositories.repositories import SocietyRepository
from app.schemas.quote import QuoteReviseRequest
from app.schemas.society import SocietyJoinRequest
from app.schemas.user import UserDB, UserRole, UserRoleSelection, UserUpdate
from app.security.jwt import create_access_token, create_refresh_token, decode_token


def _google_payload(sub: str, email: str, name: str, email_verified: bool = True) -> dict:
    return {
        "sub": sub,
        "email": email,
        "email_verified": email_verified,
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


class TestUserManagementSchemasAndAuth(unittest.TestCase):
    """Offline unit tests for schemas, JWT token types, and RBAC dependencies."""

    def test_user_update_rejects_blank_strings_and_cleans_lists(self):
        with self.assertRaises(ValidationError):
            UserUpdate(name="   ")
        with self.assertRaises(ValidationError):
            UserUpdate(phone="   ")
        with self.assertRaises(ValidationError):
            UserUpdate(team_size=0)

        cleaned = UserUpdate(
            name="  CoolCare Services  ",
            city="  Pune ",
            service_categories=[" AC Service ", "AC Service", ""],
            service_pincodes=[" 411045 ", "411045", " 411057 "],
        )
        self.assertEqual(cleaned.name, "CoolCare Services")
        self.assertEqual(cleaned.city, "Pune")
        self.assertEqual(cleaned.service_categories, ["AC Service"])
        self.assertEqual(cleaned.service_pincodes, ["411045", "411057"])

    def test_user_role_selection_validation(self):
        self.assertEqual(UserRoleSelection(role="vendor").role, UserRole.vendor)
        with self.assertRaises(ValidationError):
            UserRoleSelection(role="admin")

    def test_society_join_and_quote_revision_reject_whitespace(self):
        with self.assertRaises(ValidationError):
            SocietyJoinRequest(block=" ", flat_number="101")
        with self.assertRaises(ValidationError):
            QuoteReviseRequest(message="   ")

    def test_jwt_access_and_refresh_type_isolation(self):
        access = create_access_token("user-123")
        refresh = create_refresh_token("user-123")

        self.assertEqual(decode_token(access, expected_type="access")["sub"], "user-123")
        self.assertEqual(decode_token(refresh, expected_type="refresh")["sub"], "user-123")

        with self.assertRaises(HTTPException) as ctx:
            decode_token(refresh, expected_type="access")
        self.assertEqual(ctx.exception.status_code, 401)

    def test_refresh_rejects_when_atomic_rotation_was_already_claimed(self):
        user_id = str(ObjectId())
        refresh_token = create_refresh_token(user_id)

        class SessionRepo:
            async def get_active_by_hash(self, _token_hash):
                return {"user_id": user_id}

            async def revoke_by_hash(self, _token_hash):
                return False

        class UserRepo:
            async def get_by_id(self, _user_id):
                return {
                    "_id": ObjectId(user_id),
                    "email": "refresh@example.com",
                    "name": "Refresh User",
                    "role": "resident",
                    "status": "active",
                }

        async def _rotate():
            return await refresh_access_token(
                RefreshTokenRequest(refresh_token=refresh_token),
                UserRepo(),
                SessionRepo(),
            )

        with self.assertRaises(HTTPException) as ctx:
            asyncio.run(_rotate())
        self.assertEqual(ctx.exception.status_code, 401)

    def test_society_search_escapes_regex_metacharacters(self):
        class Cursor:
            def sort(self, *_args):
                return self

            def limit(self, *_args):
                return self

            async def to_list(self, length):
                return []

        class Collection:
            query = None

            def find(self, query):
                self.query = query
                return Cursor()

        collection = Collection()
        asyncio.run(SocietyRepository(collection).search("North.*(A)"))

        def find_regex(value):
            if isinstance(value, dict):
                for key, child in value.items():
                    if key == "$regex":
                        return child
                    found = find_regex(child)
                    if found is not None:
                        return found
            elif isinstance(value, list):
                for child in value:
                    found = find_regex(child)
                    if found is not None:
                        return found
            return None

        self.assertEqual(find_regex(collection.query), r"North\.\*\(A\)")

    def test_rbac_dependencies_enforce_roles(self):
        res_user = UserDB(
            _id=str(ObjectId()),
            email="res@example.com",
            name="Res",
            role=UserRole.resident,
            is_coordinator=False,
        )
        coord_user = UserDB(
            _id=str(ObjectId()),
            email="coord@example.com",
            name="Coord",
            role=UserRole.resident,
            is_coordinator=True,
        )
        vendor_unverified = UserDB(
            _id=str(ObjectId()),
            email="v1@example.com",
            name="V1",
            role=UserRole.vendor,
            is_verified=False,
        )
        vendor_verified = UserDB(
            _id=str(ObjectId()),
            email="v2@example.com",
            name="V2",
            role=UserRole.vendor,
            is_verified=True,
        )

        async def _check():
            self.assertEqual((await require_resident(res_user)).email, "res@example.com")
            self.assertEqual((await require_coordinator(coord_user)).email, "coord@example.com")
            self.assertEqual((await require_vendor(vendor_unverified)).email, "v1@example.com")
            self.assertEqual(
                (await require_verified_vendor(vendor_verified)).email, "v2@example.com"
            )

            with self.assertRaises(HTTPException) as c1:
                await require_coordinator(res_user)
            self.assertEqual(c1.exception.status_code, 403)

            with self.assertRaises(HTTPException) as c2:
                await require_verified_vendor(vendor_unverified)
            self.assertEqual(c2.exception.status_code, 403)

            with self.assertRaises(HTTPException) as c3:
                await require_resident(vendor_verified)
            self.assertEqual(c3.exception.status_code, 403)

        asyncio.run(_check())


class TestUserManagementIntegration(unittest.TestCase):
    """End-to-end API + MongoDB Atlas tests for User & Role Management."""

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
            soc = await db.societies.insert_one(
                {
                    "name": "Green Valley Residency",
                    "short_name": "Green Valley",
                    "city": "Pune",
                    "area": "Baner",
                    "pincode": "411045",
                    "active": True,
                }
            )
            return str(soc.inserted_id)

        cls.society_id = cls.client.portal.call(_setup)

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

    def test_01_unverified_google_email_rejected(self):
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("sub-unverified", "unv@example.com", "Unv", email_verified=False),
        ):
            res = self.client.post("/api/v1/auth/google", json={"id_token": "tok"})
        self.assertEqual(res.status_code, 401)

    def test_02_onboarding_role_selection_profile_update_and_lock(self):
        # 1. Login without explicit role -> role_selected starts False
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("sub-onboard", "onboard@example.com", "Onboard User"),
        ):
            login_res = self.client.post("/api/v1/auth/google", json={"id_token": "tok-onboard"})
        self.assertEqual(login_res.status_code, 200, login_res.text)
        data = login_res.json()
        self.assertFalse(data["user"]["role_selected"])
        headers = {"Authorization": f"Bearer {data['access_token']}"}

        # 2. Resident cannot set vendor-only fields
        forbidden = self.client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"business_name": "Should Fail", "team_size": 3},
        )
        self.assertEqual(forbidden.status_code, 403)

        # 3. Switch role to vendor before onboarding lock
        role_res = self.client.post(
            "/api/v1/users/me/role",
            headers=headers,
            json={"role": "vendor"},
        )
        self.assertEqual(role_res.status_code, 200, role_res.text)
        self.assertEqual(role_res.json()["role"], "vendor")
        self.assertTrue(role_res.json()["role_selected"])

        # 4. Vendor cannot set resident-only unit_number
        bad_vendor = self.client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"unit_number": "A-101"},
        )
        self.assertEqual(bad_vendor.status_code, 403)

        # 5. Vendor saves onboarding details safely
        ven_patch = self.client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={
                "business_name": "CoolCare Services",
                "phone": "+91 9876543210",
                "city": "Pune",
                "team_size": 5,
                "service_categories": ["AC Service"],
                "service_pincodes": ["411045"],
                "is_verified": True,
            },
        )
        self.assertEqual(ven_patch.status_code, 200, ven_patch.text)
        self.assertEqual(ven_patch.json()["business_name"], "CoolCare Services")
        self.assertEqual(ven_patch.json()["team_size"], 5)
        self.assertFalse(ven_patch.json()["is_verified"])

        # 6. Once verified in DB, role switching returns 409 Conflict
        vendor_id = ven_patch.json()["_id"]

        async def _verify():
            await connection.get_db().users.update_one(
                {"_id": ObjectId(vendor_id)}, {"$set": {"is_verified": True}}
            )

        self.client.portal.call(_verify)
        locked = self.client.post(
            "/api/v1/users/me/role",
            headers=headers,
            json={"role": "resident"},
        )
        self.assertEqual(locked.status_code, 409)

    def test_03_db_coordinator_resolution_and_logout_all(self):
        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("sub-coord-mem", "coordmem@example.com", "Coord Mem"),
        ):
            login_res = self.client.post(
                "/api/v1/auth/google",
                json={"id_token": "tok-coord-mem", "role": "resident"},
            )
        self.assertEqual(login_res.status_code, 200)
        token = login_res.json()["access_token"]
        refresh = login_res.json()["refresh_token"]
        user_id = login_res.json()["user"]["_id"]
        headers = {"Authorization": f"Bearer {token}"}

        # Join society
        join_res = self.client.post(
            f"/api/v1/societies/{self.society_id}/join",
            headers=headers,
            json={"block": "B", "flat_number": "402"},
        )
        self.assertEqual(join_res.status_code, 201)

        # Role switch locked after joining society
        self.assertEqual(
            self.client.post("/api/v1/users/me/role", headers=headers, json={"role": "vendor"}).status_code,
            409,
        )

        # Promote solely on society_members (users.is_coordinator remains False)
        async def _promote_membership():
            await connection.get_db().society_members.update_one(
                {"society_id": self.society_id, "user_id": user_id},
                {"$set": {"is_coordinator": True}},
            )

        self.client.portal.call(_promote_membership)

        me_res = self.client.get("/api/v1/users/me", headers=headers)
        self.assertEqual(me_res.status_code, 200)
        self.assertTrue(me_res.json()["is_coordinator"])

        with patch(
            "app.api.routers.auth.id_token.verify_oauth2_token",
            return_value=_google_payload("sub-coord-mem", "coordmem@example.com", "Coord Mem"),
        ):
            relogin = self.client.post(
                "/api/v1/auth/google",
                json={"id_token": "tok-coord-mem", "role": "resident"},
            )
        self.assertEqual(relogin.status_code, 200, relogin.text)
        self.assertTrue(relogin.json()["user"]["is_coordinator"])

        rotated = self.client.post(
            "/api/v1/auth/refresh", json={"refresh_token": refresh}
        )
        self.assertEqual(rotated.status_code, 200, rotated.text)
        self.assertTrue(rotated.json()["user"]["is_coordinator"])

        # logout-all revokes active refresh sessions
        out_all = self.client.post("/api/v1/auth/logout-all", headers=headers)
        self.assertEqual(out_all.status_code, 204)
        self.assertEqual(
            self.client.post("/api/v1/auth/refresh", json={"refresh_token": refresh}).status_code,
            401,
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
