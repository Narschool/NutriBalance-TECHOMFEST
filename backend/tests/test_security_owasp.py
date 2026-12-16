from __future__ import annotations

import io
import os
import unittest
from datetime import date

from PIL import Image

from app.core.rate_limit import rate_limiter
from tests.test_helpers import create_test_client, make_test_image_bytes


class SecurityOwaspTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client, self.session_factory, self.tmp_dir = create_test_client()

    def tearDown(self) -> None:
        self.client.close()
        self.client.test_engine.dispose()  # type: ignore[attr-defined]
        self.tmp_dir.cleanup()

    def _register(self, email: str) -> dict:
        resp = self.client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": "StrongPassword123!",
                "full_name": "User",
                "privacy_consent_accepted": True,
            },
        )
        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        return {
            "headers": {"Authorization": f"Bearer {data['access_token']}"},
            "refresh_token": data["refresh_token"],
            "session_id": data["session_id"],
            "user_id": data["user"]["id"],
        }

    def test_bola_idor_cross_user_isolation(self) -> None:
        user_a = self._register("usera@kampus.ac.id")
        user_b = self._register("userb@kampus.ac.id")

        rice_id = self.client.get("/api/v1/foods/search?q=Nasi").json()["items"][0]["id"]
        meal_a = self.client.post(
            "/api/v1/meals",
            headers=user_a["headers"],
            json={
                "meal_type": "lunch",
                "consumed_date": date.today().isoformat(),
                "items": [{"food_id": rice_id, "portion_grams": 150.0}],
            },
        ).json()

        scan_a = self.client.post(
            "/api/v1/food-scans",
            headers=user_a["headers"],
            files={"file": ("meal.jpg", make_test_image_bytes(), "image/jpeg")},
        ).json()

        plan_a = self.client.post(
            "/api/v1/meal-plans",
            headers=user_a["headers"],
            json={
                "title": "Private Plan",
                "start_date": date.today().isoformat(),
                "end_date": date.today().isoformat(),
            },
        ).json()

        # User B attempts to access User A's resources -> all denied (404/403)
        self.assertEqual(
            self.client.get(f"/api/v1/meals/{meal_a['id']}", headers=user_b["headers"]).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(
                f"/api/v1/meals/{meal_a['id']}", headers=user_b["headers"]
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/food-scans/{scan_a['scan_id']}", headers=user_b["headers"]
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(
                f"/api/v1/food-scans/{scan_a['scan_id']}/image-url", headers=user_b["headers"]
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.post(
                f"/api/v1/meal-plans/{plan_a['id']}/items",
                headers=user_b["headers"],
                json={
                    "plan_date": date.today().isoformat(),
                    "meal_type": "dinner",
                    "food_id": rice_id,
                    "portion_grams": 100.0,
                },
            ).status_code,
            404,
        )
        # User B's mood checkins do not leak User A's checkins
        self.client.post(
            "/api/v1/stress/checkins",
            headers=user_a["headers"],
            json={
                "mood_state": "anxious",
                "stress_level": 5,
                "academic_workload": 5,
                "optional_note": "Very private note",
            },
        )
        b_checkins = self.client.get("/api/v1/stress/checkins", headers=user_b["headers"]).json()
        self.assertEqual(b_checkins, [])

    def test_refresh_token_reuse_revokes_family_and_session(self) -> None:
        user = self._register("reuse@kampus.ac.id")
        rt1 = user["refresh_token"]

        # Legitimate rotation
        r_ok = self.client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
        self.assertEqual(r_ok.status_code, 200)
        rt2 = r_ok.json()["refresh_token"]
        new_access = r_ok.json()["access_token"]

        # Replay of rt1 -> triggers reuse detection -> revokes entire family & session
        r_replay = self.client.post("/api/v1/auth/refresh", json={"refresh_token": rt1})
        self.assertEqual(r_replay.status_code, 401)

        # Even rt2 and access token from that compromised session are now rejected!
        r_after = self.client.post("/api/v1/auth/refresh", json={"refresh_token": rt2})
        self.assertEqual(r_after.status_code, 401)
        me_after = self.client.get(
            "/api/v1/auth/me", headers={"Authorization": f"Bearer {new_access}"}
        )
        self.assertEqual(me_after.status_code, 401)

    def test_unauthorized_and_malformed_tokens(self) -> None:
        self.assertEqual(self.client.get("/api/v1/profile").status_code, 401)
        self.assertEqual(
            self.client.get(
                "/api/v1/profile", headers={"Authorization": "Bearer invalid.jwt.token"}
            ).status_code,
            401,
        )

    def test_mass_assignment_and_no_password_leakage(self) -> None:
        user = self._register("mass@kampus.ac.id")
        me = self.client.get("/api/v1/auth/me", headers=user["headers"]).json()
        self.assertNotIn("password_hash", str(me))

        rice_id = self.client.get("/api/v1/foods/search?q=Nasi").json()["items"][0]["id"]
        # Attempt to inject client-supplied nutritional totals -> rejected (422)
        bad_meal = self.client.post(
            "/api/v1/meals",
            headers=user["headers"],
            json={
                "meal_type": "lunch",
                "calories": 99999,
                "items": [{"food_id": rice_id, "portion_grams": 100.0}],
            },
        )
        self.assertEqual(bad_meal.status_code, 422)

    def test_sql_injection_payload_in_search_safe(self) -> None:
        resp = self.client.get("/api/v1/foods/search?q=' OR '1'='1'; DROP TABLE users;--")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()["items"], [])

    def test_image_upload_security_rejects_polyglot_tiny_oversized_and_strips_exif(self) -> None:
        user = self._register("upload@kampus.ac.id")

        # 1. HTML/Script payload disguised as .jpg
        fake = self.client.post(
            "/api/v1/food-scans",
            headers=user["headers"],
            files={"file": ("evil.jpg", b"<html><script>alert(1)</script></html>", "image/jpeg")},
        )
        self.assertEqual(fake.status_code, 400)

        # 2. Tiny image below 64x64
        tiny = make_test_image_bytes(width=16, height=16)
        tiny_resp = self.client.post(
            "/api/v1/food-scans",
            headers=user["headers"],
            files={"file": ("tiny.jpg", tiny, "image/jpeg")},
        )
        self.assertEqual(tiny_resp.status_code, 400)

        # 3. Oversized > 10 MB payload rejected
        oversized = b"\xff\xd8\xff" + (b"0" * (10 * 1024 * 1024 + 512))
        big_resp = self.client.post(
            "/api/v1/food-scans",
            headers=user["headers"],
            files={"file": ("huge.jpg", oversized, "image/jpeg")},
        )
        self.assertEqual(big_resp.status_code, 413)

        # 4. Valid JPEG with EXIF metadata -> re-encoded cleanly without EXIF!
        exif_bytes = make_test_image_bytes("JPEG", with_exif_gps=True)
        ok_resp = self.client.post(
            "/api/v1/food-scans",
            headers=user["headers"],
            files={"file": ("gps.jpg", exif_bytes, "image/jpeg")},
        )
        self.assertEqual(ok_resp.status_code, 201)
        scan_id = ok_resp.json()["scan_id"]
        signed_url = self.client.get(
            f"/api/v1/food-scans/{scan_id}/image-url", headers=user["headers"]
        ).json()["signed_url"]
        stored_bytes = self.client.get(signed_url, headers=user["headers"]).content
        with Image.open(io.BytesIO(stored_bytes)) as clean_img:
            self.assertEqual(len(clean_img.getexif()), 0)

    def test_security_headers_and_rate_limiting(self) -> None:
        health = self.client.get("/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(health.headers.get("x-frame-options"), "DENY")

        # Trigger strict auth rate limit
        os.environ["AUTH_RATE_LIMIT_PER_MINUTE"] = "3"
        from app.core.config import get_settings

        get_settings.cache_clear()
        rate_limiter.reset()

        statuses = []
        for _ in range(5):
            r = self.client.post(
                "/api/v1/auth/login",
                json={"email": "nobody@kampus.ac.id", "password": "WrongPassword123!"},
            )
            statuses.append(r.status_code)
        self.assertIn(429, statuses)

    def test_malformed_json_and_password_reset_anti_enumeration(self) -> None:
        bad_json = self.client.post(
            "/api/v1/auth/login",
            content="{not-valid-json",
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(bad_json.status_code, 422)
        self.assertIn("error", bad_json.json())

        reset_unknown = self.client.post(
            "/api/v1/auth/password-reset",
            json={"email": "nonexistent@kampus.ac.id"},
        )
        self.assertEqual(reset_unknown.status_code, 200)
        self.assertIn("If an account exists", reset_unknown.json()["message"])


if __name__ == "__main__":
    unittest.main()
