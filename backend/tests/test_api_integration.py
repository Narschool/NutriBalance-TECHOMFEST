from __future__ import annotations

import unittest
from datetime import date

from tests.test_helpers import create_test_client, make_test_image_bytes


class ApiIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client, self.session_factory, self.tmp_dir = create_test_client()

    def tearDown(self) -> None:
        self.client.close()
        self.client.test_engine.dispose()  # type: ignore[attr-defined]
        self.tmp_dir.cleanup()

    def _register_and_auth(self, email: str = "student@kampus.ac.id") -> dict:
        resp = self.client.post(
            "/api/v1/auth/register",
            json={
                "email": email,
                "password": "StrongPassword123!",
                "full_name": "Nareswari",
                "privacy_consent_accepted": True,
            },
        )
        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        return {
            "headers": {"Authorization": f"Bearer {data['access_token']}"},
            "refresh_token": data["refresh_token"],
            "user_id": data["user"]["id"],
        }

    def test_full_end_to_end_nutrition_ai_planner_stress_flow(self) -> None:
        auth = self._register_and_auth()
        headers = auth["headers"]

        # 1. Profile & append-only anthropometrics + AKG calculation
        prof_1 = self.client.put(
            "/api/v1/profile",
            headers=headers,
            json={
                "age_years": 20,
                "biological_sex": "female",
                "activity_level": "moderate",
                "weight_kg": 54.0,
                "height_cm": 160.0,
                "allergies": [
                    {
                        "allergen_code": "peanut",
                        "allergen_name": "Peanut",
                        "severity": "severe",
                    }
                ],
                "budget": {"currency": "IDR", "daily_budget": 35000.0, "weekly_budget": 240000.0},
            },
        )
        self.assertEqual(prof_1.status_code, 200, prof_1.text)
        self.assertEqual(prof_1.json()["anthropometric_history_count"], 1)

        prof_2 = self.client.put(
            "/api/v1/profile",
            headers=headers,
            json={"weight_kg": 55.0},
        )
        self.assertEqual(prof_2.status_code, 200)
        self.assertEqual(prof_2.json()["anthropometric_history_count"], 2)

        akg = self.client.get("/api/v1/profile/akg", headers=headers)
        self.assertEqual(akg.status_code, 200)
        self.assertIn("iron_mg", akg.json()["targets_json"])

        # 2. Food catalog search
        search = self.client.get("/api/v1/foods/search?q=Nasi")
        self.assertEqual(search.status_code, 200)
        rice_id = next(item["id"] for item in search.json()["items"] if item["name_id"] == "Nasi Putih")
        nutrients = self.client.get(f"/api/v1/foods/{rice_id}/nutrients")
        self.assertEqual(nutrients.status_code, 200)
        vit_c = next(n for n in nutrients.json()["nutrients"] if n["nutrient_code"] == "vitamin_c_mg")
        self.assertIsNone(vit_c["amount_per_100g"])  # Missing TKPI value stays null, never 0

        # 3. Manual meal logging & daily aggregation
        today_str = date.today().isoformat()
        meal_resp = self.client.post(
            "/api/v1/meals",
            headers=headers,
            json={
                "meal_type": "breakfast",
                "consumed_date": today_str,
                "title": "Sarapan Pagi",
                "items": [{"food_id": rice_id, "portion_grams": 100.0}],
            },
        )
        self.assertEqual(meal_resp.status_code, 201, meal_resp.text)
        self.assertAlmostEqual(meal_resp.json()["nutrition"]["nutrients"]["energy_kcal"], 180.0)

        daily = self.client.get(f"/api/v1/nutrition/daily/{today_str}", headers=headers)
        self.assertEqual(daily.status_code, 200)
        self.assertEqual(daily.json()["summary"]["meal_count"], 1)

        # 4. AI Food Scan -> item correction -> idempotent confirmation
        img_bytes = make_test_image_bytes("JPEG")
        scan_resp = self.client.post(
            "/api/v1/food-scans",
            headers=headers,
            files={"file": ("lunch.jpg", img_bytes, "image/jpeg")},
            data={"meal_type": "lunch", "auto_analyze": "true"},
        )
        self.assertEqual(scan_resp.status_code, 201, scan_resp.text)
        scan_data = scan_resp.json()
        self.assertEqual(scan_data["status"], "completed")
        self.assertGreaterEqual(len(scan_data["detected_items"]), 1)
        scan_id = scan_data["scan_id"]
        item_id = scan_data["detected_items"][0]["id"]

        # Signed URL & private image fetch
        url_resp = self.client.get(f"/api/v1/food-scans/{scan_id}/image-url", headers=headers)
        self.assertEqual(url_resp.status_code, 200)
        img_dl = self.client.get(url_resp.json()["signed_url"], headers=headers)
        self.assertEqual(img_dl.status_code, 200)
        self.assertEqual(img_dl.headers["content-type"], "image/jpeg")

        # Patch portion
        patch_resp = self.client.patch(
            f"/api/v1/food-scans/{scan_id}/items/{item_id}",
            headers=headers,
            json={"corrected_grams": 180.0},
        )
        self.assertEqual(patch_resp.status_code, 200)
        self.assertEqual(patch_resp.json()["detected_items"][0]["effective_portion_grams"], 180.0)

        # Confirm twice -> idempotent, creates only ONE meal
        c1 = self.client.post(
            f"/api/v1/food-scans/{scan_id}/confirm",
            headers=headers,
            json={"consumed_date": today_str},
        )
        c2 = self.client.post(
            f"/api/v1/food-scans/{scan_id}/confirm",
            headers=headers,
            json={"consumed_date": today_str},
        )
        self.assertEqual(c1.status_code, 201, c1.text)
        self.assertEqual(c2.status_code, 201, c2.text)
        self.assertEqual(c1.json()["id"], c2.json()["id"])

        daily_after = self.client.get(f"/api/v1/nutrition/daily/{today_str}", headers=headers)
        self.assertEqual(daily_after.json()["summary"]["meal_count"], 2)

        # 5. Recommendations & Simulation (peanut excluded!)
        rec_foods = self.client.get(f"/api/v1/recommendations/foods?target_date={today_str}", headers=headers)
        self.assertEqual(rec_foods.status_code, 200, rec_foods.text)
        rec_names = [i["name_id"] for i in rec_foods.json()["items"]]
        self.assertNotIn("Kacang Tanah Sangrai", rec_names)

        sim = self.client.post(
            "/api/v1/recommendations/simulate",
            headers=headers,
            json={"target_date": today_str, "items": [{"food_id": rice_id, "portion_grams": 100.0}]},
        )
        self.assertEqual(sim.status_code, 200)
        self.assertFalse(sim.json()["is_persisted"])

        # 6. Meal planner kept separate from consumed meals
        plan = self.client.post(
            "/api/v1/meal-plans",
            headers=headers,
            json={
                "title": "Rencana Minggu Ini",
                "start_date": today_str,
                "end_date": today_str,
                "target_daily_budget": 30000.0,
            },
        )
        self.assertEqual(plan.status_code, 201)
        self.assertFalse(plan.json()["counts_toward_consumed_intake"])
        plan_id = plan.json()["id"]
        self.client.post(
            f"/api/v1/meal-plans/{plan_id}/items",
            headers=headers,
            json={
                "plan_date": today_str,
                "meal_type": "dinner",
                "food_id": rice_id,
                "portion_grams": 200.0,
            },
        )
        # Daily meal count remains 2 (planned meals do not count as consumed!)
        daily_still = self.client.get(f"/api/v1/nutrition/daily/{today_str}", headers=headers)
        self.assertEqual(daily_still.json()["summary"]["meal_count"], 2)

        # Shopping list from meal plan
        slist = self.client.post(
            "/api/v1/shopping-lists",
            headers=headers,
            json={"title": "Belanja Mingguan", "meal_plan_id": plan_id},
        )
        self.assertEqual(slist.status_code, 201)
        self.assertEqual(len(slist.json()["items"]), 1)

        # 7. Stress check-in & breathing session
        checkin = self.client.post(
            "/api/v1/stress/checkins",
            headers=headers,
            json={
                "mood_state": "stressed",
                "stress_level": 4,
                "academic_workload": 5,
                "energy_level": 2,
            },
        )
        self.assertEqual(checkin.status_code, 201)
        self.assertEqual(checkin.json()["support"]["rule_code"], "HIGH_STRESS_HIGH_WORKLOAD")

        breath = self.client.post(
            "/api/v1/stress/breathing-sessions",
            headers=headers,
            json={
                "technique": "box_4_4_4_4",
                "planned_seconds": 120,
                "completed_seconds": 120,
                "completed": True,
            },
        )
        self.assertEqual(breath.status_code, 201)

        quests_before = self.client.get("/api/v1/stress/quests", headers=headers)
        self.assertEqual(quests_before.status_code, 200)
        self.assertGreaterEqual(quests_before.json()["sprout_points"], 1)
        quest_done = self.client.post("/api/v1/stress/quests/daily_veggie_lunch/complete", headers=headers)
        self.assertEqual(quest_done.status_code, 200)
        veggie_q = next(q for q in quest_done.json()["daily_quests"] if q["code"] == "daily_veggie_lunch")
        self.assertTrue(veggie_q["completed"])

        quests_before = self.client.get("/api/v1/stress/quests", headers=headers)
        self.assertEqual(quests_before.status_code, 200)
        self.assertGreaterEqual(quests_before.json()["sprout_points"], 1)
        quest_done = self.client.post(
            "/api/v1/stress/quests/daily_veggie_lunch/complete", headers=headers
        )
        self.assertEqual(quest_done.status_code, 200)
        veggie_q = next(
            q for q in quest_done.json()["daily_quests"] if q["code"] == "daily_veggie_lunch"
        )
        self.assertTrue(veggie_q["completed"])

        # 8. Progress weekly & history
        weekly = self.client.get("/api/v1/progress/weekly", headers=headers)
        self.assertEqual(weekly.status_code, 200)
        self.assertEqual(weekly.json()["logged_days"], 1)

        # 9. Blurry/uniform image fails gracefully without blocking manual logging
        blurry_bytes = make_test_image_bytes("JPEG", uniform=True)
        blurry_scan = self.client.post(
            "/api/v1/food-scans",
            headers=headers,
            files={"file": ("blank.jpg", blurry_bytes, "image/jpeg")},
        )
        self.assertEqual(blurry_scan.status_code, 201)
        self.assertEqual(blurry_scan.json()["status"], "failed")
        self.assertEqual(blurry_scan.json()["failure_reason"], "IMAGE_TOO_BLURRY")

        # 10. UU PDP Data Export & Account Deletion
        exported = self.client.get("/api/v1/auth/export", headers=headers)
        self.assertEqual(exported.status_code, 200)
        self.assertEqual(exported.json()["account"]["email"], "student@kampus.ac.id")
        self.assertGreaterEqual(len(exported.json()["meals"]), 2)

        deleted = self.client.delete("/api/v1/auth/account", headers=headers)
        self.assertEqual(deleted.status_code, 200)
        after_delete = self.client.get("/api/v1/auth/me", headers=headers)
        self.assertEqual(after_delete.status_code, 401)

    def test_custom_food_creation_and_meal_logging(self) -> None:
        auth = self._register_and_auth("customfood@kampus.ac.id")
        headers = auth["headers"]

        created = self.client.post(
            "/api/v1/foods",
            headers=headers,
            json={
                "name_id": "Nasi Telur Kos Spesial",
                "category_code": "mixed_dishes",
                "serving_unit_code": "porsi",
                "serving_grams": 220.0,
                "energy_kcal_per_100g": 165.0,
                "protein_g_per_100g": 7.5,
                "carbs_g_per_100g": 21.0,
                "fat_g_per_100g": 5.5,
                "estimated_price_idr_per_serving": 12000,
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        food_data = created.json()
        self.assertFalse(food_data["is_verified"])
        self.assertAlmostEqual(food_data["energy_kcal_per_100g"], 165.0)

        nutrients_resp = self.client.get(f"/api/v1/foods/{food_data['id']}/nutrients")
        self.assertEqual(nutrients_resp.status_code, 200, nutrients_resp.text)
        # Unspecified nutrients must remain None, never fabricated as 0
        vit_c = next(n for n in nutrients_resp.json()["nutrients"] if n["nutrient_code"] == "vitamin_c_mg")
        self.assertIsNone(vit_c["amount_per_100g"])
        self.assertEqual(vit_c["data_quality_flag"], "unavailable")

        meal_resp = self.client.post(
            "/api/v1/meals",
            headers=headers,
            json={
                "meal_type": "lunch",
                "consumed_date": date.today().isoformat(),
                "title": "Makan Siang Custom",
                "items": [{"food_id": food_data["id"], "portion_grams": 200.0}],
            },
        )
        self.assertEqual(meal_resp.status_code, 201, meal_resp.text)
        self.assertAlmostEqual(meal_resp.json()["nutrition"]["nutrients"]["energy_kcal"], 330.0)
        self.assertIsNone(meal_resp.json()["nutrition"]["nutrients"]["vitamin_c_mg"])

    def test_budget_expenses_and_shopping_list_crud(self) -> None:
        auth = self._register_and_auth("budgettest@kampus.ac.id")
        headers = auth["headers"]

        # 1. Expenses CRUD
        created = self.client.post(
            "/api/v1/budget/expenses",
            headers=headers,
            json={
                "title": "Nasi Ayam Geprek",
                "amount_idr": 15000,
                "category": "Makan Siang",
                "source_place": "Kantin Kampus",
                "expense_date": date.today().isoformat(),
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        expense_id = created.json()["id"]
        self.assertEqual(created.json()["amount_idr"], 15000)

        listed = self.client.get("/api/v1/budget/expenses", headers=headers)
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.json()["spent_today_idr"], 15000)
        self.assertEqual(len(listed.json()["items"]), 1)

        updated = self.client.patch(
            f"/api/v1/budget/expenses/{expense_id}",
            headers=headers,
            json={"amount_idr": 18000, "title": "Nasi Ayam Geprek Jumbo"},
        )
        self.assertEqual(updated.status_code, 200, updated.text)
        self.assertEqual(updated.json()["amount_idr"], 18000)

        deleted = self.client.delete(f"/api/v1/budget/expenses/{expense_id}", headers=headers)
        self.assertEqual(deleted.status_code, 200, deleted.text)

        after_del = self.client.get("/api/v1/budget/expenses", headers=headers)
        self.assertEqual(after_del.status_code, 200)
        self.assertEqual(after_del.json()["spent_today_idr"], 0)
        self.assertEqual(len(after_del.json()["items"]), 0)

        # 2. Shopping Lists CRUD
        lists_before = self.client.get("/api/v1/shopping-lists", headers=headers)
        self.assertEqual(lists_before.status_code, 200, lists_before.text)

        added_item = self.client.post(
            "/api/v1/shopping-lists/latest/items",
            headers=headers,
            json={
                "item_name": "Bawang Putih",
                "quantity_grams": 100.0,
                "estimated_cost_idr": 4500,
            },
        )
        self.assertEqual(added_item.status_code, 201, added_item.text)
        list_id = added_item.json()["id"]
        item_id = added_item.json()["items"][0]["id"]
        self.assertEqual(added_item.json()["total_estimated_cost_idr"], 4500)

        toggled = self.client.patch(
            f"/api/v1/shopping-lists/{list_id}/items/{item_id}",
            headers=headers,
            json={"is_purchased": True},
        )
        self.assertEqual(toggled.status_code, 200, toggled.text)
        self.assertTrue(toggled.json()["items"][0]["is_purchased"])

        removed = self.client.delete(
            f"/api/v1/shopping-lists/{list_id}/items/{item_id}",
            headers=headers,
        )
        self.assertEqual(removed.status_code, 200, removed.text)
        self.assertEqual(len(removed.json()["items"]), 0)

    def test_vision_tkpi_matching_indonesian_dishes(self) -> None:
        from app.ai.pipelines.food_recognition import match_food_name_to_tkpi

        with self.session_factory() as db:
            rice = match_food_name_to_tkpi(db, "Nasi Goreng", top_k=2)
            self.assertGreaterEqual(len(rice), 1)
            self.assertEqual(rice[0]["name_id"], "Nasi Goreng Telur")

            egg = match_food_name_to_tkpi(db, "Telur Mata Sapi", top_k=2)
            self.assertGreaterEqual(len(egg), 1)
            self.assertEqual(egg[0]["name_id"], "Telur Ceplok")

            chicken = match_food_name_to_tkpi(db, "Ayam Goreng", top_k=2)
            self.assertGreaterEqual(len(chicken), 1)
            self.assertEqual(chicken[0]["name_id"], "Ayam Goreng Kampung")

    def test_recommendation_dislike_returns_alternatives_and_persists(self) -> None:
        auth = self._register_and_auth("dislike_alt@kampus.ac.id")
        headers = auth["headers"]

        recs = self.client.get(
            "/api/v1/recommendations/foods?focus_nutrient=iron_mg&limit=6",
            headers=headers,
        )
        self.assertEqual(recs.status_code, 200, recs.text)
        items = recs.json()["items"]
        self.assertGreaterEqual(len(items), 2)
        disliked_id = items[0]["food_id"]

        alt = self.client.post(
            "/api/v1/recommendations/dislike-alternative",
            headers=headers,
            json={
                "food_id": disliked_id,
                "recommendation_id": recs.json()["recommendation_id"],
                "focus_nutrient": "iron_mg",
                "exclude_food_ids": [disliked_id],
                "persist_dislike": True,
                "limit": 4,
            },
        )
        self.assertEqual(alt.status_code, 200, alt.text)
        alt_data = alt.json()
        self.assertTrue(alt_data["persisted_to_profile"])
        self.assertNotIn(disliked_id, [a["food_id"] for a in alt_data["alternatives"]])

        # Confirm disliked food is excluded in subsequent recommendations too
        after = self.client.get(
            "/api/v1/recommendations/foods?focus_nutrient=iron_mg&limit=10",
            headers=headers,
        )
        self.assertEqual(after.status_code, 200)
        self.assertNotIn(disliked_id, [a["food_id"] for a in after.json()["items"]])

    def test_notifications_lifecycle_dedupe_preferences_and_bola(self) -> None:
        user_a = self._register_and_auth("notif_a@kampus.ac.id")
        user_b = self._register_and_auth("notif_b@kampus.ac.id")
        headers_a = user_a["headers"]
        headers_b = user_b["headers"]

        # Initial fetch creates contextual daily notifications
        first = self.client.get("/api/v1/notifications", headers=headers_a)
        self.assertEqual(first.status_code, 200, first.text)
        data1 = first.json()
        self.assertGreaterEqual(len(data1["items"]), 3)
        self.assertEqual(data1["unread_count"], len(data1["items"]))
        self.assertTrue(data1["preferences"]["enabled"])

        # Repeated fetch must not duplicate daily notifications
        second = self.client.get("/api/v1/notifications", headers=headers_a)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(len(second.json()["items"]), len(data1["items"]))

        first_id = data1["items"][0]["id"]
        second_id = data1["items"][1]["id"]

        # BOLA check: user B cannot mark read or dismiss user A's notification
        self.assertEqual(
            self.client.patch(f"/api/v1/notifications/{first_id}/read", headers=headers_b).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(f"/api/v1/notifications/{first_id}", headers=headers_b).status_code,
            404,
        )

        # Mark one notification as read
        marked = self.client.patch(f"/api/v1/notifications/{first_id}/read", headers=headers_a)
        self.assertEqual(marked.status_code, 200, marked.text)
        self.assertTrue(marked.json()["is_read"])

        # Dismiss second notification and ensure it stays dismissed on subsequent sync
        dismissed = self.client.delete(f"/api/v1/notifications/{second_id}", headers=headers_a)
        self.assertEqual(dismissed.status_code, 200, dismissed.text)

        after_dismiss = self.client.get("/api/v1/notifications", headers=headers_a).json()
        remaining_ids = [item["id"] for item in after_dismiss["items"]]
        self.assertNotIn(second_id, remaining_ids)
        self.assertEqual(after_dismiss["unread_count"], len(data1["items"]) - 2)

        # Mark all remaining as read
        read_all = self.client.post("/api/v1/notifications/read-all", headers=headers_a)
        self.assertEqual(read_all.status_code, 200, read_all.text)
        self.assertEqual(read_all.json()["unread_count"], 0)

        # Update preferences for user B before their first fetch (disabled -> no generated alerts)
        pref_put = self.client.put(
            "/api/v1/notifications/preferences",
            headers=headers_b,
            json={"enabled": False, "mood_reminders": False},
        )
        self.assertEqual(pref_put.status_code, 200, pref_put.text)
        self.assertFalse(pref_put.json()["enabled"])
        self.assertFalse(pref_put.json()["mood_reminders"])
        self.assertTrue(pref_put.json()["meal_reminders"])

        b_list = self.client.get("/api/v1/notifications", headers=headers_b).json()
        self.assertEqual(b_list["items"], [])
        self.assertEqual(b_list["unread_count"], 0)

    def test_meal_plan_daily_slot_sync_and_fiber_summary(self) -> None:
        auth = self._register_and_auth("slotsync@kampus.ac.id")
        headers = auth["headers"]
        today = date.today().isoformat()

        foods = self.client.get("/api/v1/foods/search?limit=5", headers=headers).json()["items"]
        self.assertGreaterEqual(len(foods), 3)
        self.assertIn("fiber_g_per_100g", foods[0])
        f1, f2, f3 = foods[0]["id"], foods[1]["id"], foods[2]["id"]

        # Append f1 to breakfast
        r1 = self.client.put(
            "/api/v1/meal-plans/slots",
            headers=headers,
            json={
                "plan_date": today,
                "meal_type": "breakfast",
                "mode": "append",
                "items": [{"food_id": f1, "portion_grams": 150}],
            },
        )
        self.assertEqual(r1.status_code, 200, r1.text)
        plan_id = r1.json()["id"]

        # Append f2 to breakfast and f3 to lunch on the same single-day plan
        r2 = self.client.put(
            "/api/v1/meal-plans/slots",
            headers=headers,
            json={
                "plan_date": today,
                "meal_type": "breakfast",
                "mode": "append",
                "items": [{"food_id": f2, "portion_grams": 100}],
            },
        )
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.json()["id"], plan_id)

        r3 = self.client.put(
            "/api/v1/meal-plans/slots",
            headers=headers,
            json={
                "plan_date": today,
                "meal_type": "lunch",
                "mode": "append",
                "items": [{"food_id": f3, "portion_grams": 120}],
            },
        )
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.json()["id"], plan_id)

        # Only 1 plan created for today (no duplicates)
        plans = self.client.get("/api/v1/meal-plans", headers=headers).json()
        self.assertEqual(len(plans), 1)
        slots = {pm["meal_type"]: pm["items"] for pm in plans[0]["planned_meals"]}
        self.assertEqual([i["food_id"] for i in slots["breakfast"]], [f1, f2])
        self.assertEqual([i["food_id"] for i in slots["lunch"]], [f3])

        # Remove f1 from breakfast; lunch untouched
        r4 = self.client.put(
            "/api/v1/meal-plans/slots",
            headers=headers,
            json={
                "plan_date": today,
                "meal_type": "breakfast",
                "mode": "remove",
                "items": [{"food_id": f1, "portion_grams": 150}],
            },
        )
        self.assertEqual(r4.status_code, 200)
        slots4 = {pm["meal_type"]: pm["items"] for pm in r4.json()["planned_meals"]}
        self.assertEqual([i["food_id"] for i in slots4["breakfast"]], [f2])
        self.assertEqual([i["food_id"] for i in slots4["lunch"]], [f3])

        # Replace breakfast with empty -> removes breakfast slot cleanly, keeps lunch
        r5 = self.client.put(
            "/api/v1/meal-plans/slots",
            headers=headers,
            json={
                "plan_date": today,
                "meal_type": "breakfast",
                "mode": "replace",
                "items": [],
            },
        )
        self.assertEqual(r5.status_code, 200)
        slots5 = {pm["meal_type"]: pm["items"] for pm in r5.json()["planned_meals"]}
        self.assertNotIn("breakfast", slots5)
        self.assertEqual([i["food_id"] for i in slots5["lunch"]], [f3])

    def test_stress_checkin_llm_meals_grounded_allergen_safe_and_private(self) -> None:
        from unittest.mock import patch

        from app.ai.schemas.explanation import (
            StressExplanationOutput,
            StressMealIngredientItem,
            StressMealSuggestionItem,
        )

        auth = self._register_and_auth("stress_llm@kampus.ac.id")
        headers = auth["headers"]

        # Register egg allergy so any LLM suggestion mentioning telur MUST be dropped
        self.client.put(
            "/api/v1/profile",
            headers=headers,
            json={"allergies": [{"allergen_code": "telur", "allergen_name": "Telur"}]},
        )

        captured_contexts = []

        def fake_llm(ctx):
            captured_contexts.append(ctx)
            return StressExplanationOutput(
                explanation_text="Saat cemas dan lelah, pilih menu hangat yang lembut dan praktis.",
                used_llm=True,
                meal_suggestions=[
                    StressMealSuggestionItem(
                        title="Telur Ceplok & Nasi",
                        rationale="Cepat dibuat saat sibuk.",
                        match_tag="Cepat",
                        prep_minutes=5,
                        ingredients=[
                            StressMealIngredientItem(name="Telur Ceplok", grams=60),
                            StressMealIngredientItem(name="Nasi Putih", grams=150),
                        ],
                    ),
                    StressMealSuggestionItem(
                        title="Nasi Putih & Bayam Rebus Hangat",
                        rationale="Hangat, lembut di perut, dan cocok saat stres tinggi 5/5.",
                        match_tag="Hangat & Lembut",
                        prep_minutes=10,
                        ingredients=[
                            StressMealIngredientItem(name="Nasi Putih", grams=150),
                            StressMealIngredientItem(name="Bayam Rebus", grams=100),
                        ],
                    ),
                ],
            )

        secret_note = "Rahasia pribadi mahasiswa XYZ-999"
        with patch(
            "app.modules.stress_support.service.generate_stress_explanation",
            side_effect=fake_llm,
        ):
            resp = self.client.post(
                "/api/v1/stress/checkins",
                headers=headers,
                json={
                    "mood_state": "anxious",
                    "stress_level": 5,
                    "academic_workload": 5,
                    "energy_level": 2,
                    "optional_note": secret_note,
                },
            )
        self.assertEqual(resp.status_code, 201, resp.text)
        data = resp.json()
        support = data["support"]
        self.assertTrue(support["llm_explanation_used"])

        # Private note must never enter the LLM prompt context
        self.assertEqual(len(captured_contexts), 1)
        self.assertNotIn(secret_note, captured_contexts[0].model_dump_json())
        self.assertGreater(len(captured_contexts[0].candidate_foods), 0)
        self.assertTrue(
            all("telur" not in line.lower() for line in captured_contexts[0].candidate_foods)
        )

        meals = support["gentle_meal_suggestions"]
        self.assertGreaterEqual(len(meals), 1)
        # Allergic egg dish must have been filtered out
        self.assertTrue(all("telur" not in m["suggestion"].lower() for m in meals))
        llm_meal = next((m for m in meals if m.get("generated_by_llm")), None)
        self.assertIsNotNone(llm_meal)
        self.assertEqual(llm_meal["match_tag"], "Hangat & Lembut")
        self.assertGreater(llm_meal["estimated_cost_idr"], 0)
        self.assertGreater(llm_meal["estimated_kcal"], 0)
        self.assertGreaterEqual(len(llm_meal["ingredients"]), 1)
        self.assertIn("food_id", llm_meal["ingredients"][0])


if __name__ == "__main__":
    unittest.main()
