# NutriBalance — Database Schema

PostgreSQL 16+ is the primary relational source of truth, managed through **SQLAlchemy 2.x** declarative models and **Alembic** migrations.

## Global Schema Conventions
- **Primary Keys**: UUID (`UUID(as_uuid=True)` / `CHAR(36)` portable UUID type for cross-engine testability).
- **Timestamps**: `created_at` and `updated_at` in UTC (`TIMESTAMP WITH TIME ZONE`).
- **Sensitive Tokens**: Only cryptographic hashes (`SHA-256`) of refresh tokens, password reset tokens, and email verification tokens are stored.
- **Missing Nutrients**: Represented explicitly as SQL `NULL` (never `0`).

---

## 1. Identity & Authentication (`2.1`)
- `users`: `id`, `email` (unique normalized lowercase), `password_hash` (Argon2id), `full_name`, `status` (`pending_verification | active | suspended | deleted`), `email_verified_at`, `deleted_at`, `created_at`, `updated_at`.
- `user_sessions`: `id`, `user_id` (FK -> `users.id`), `user_agent_hash`, `ip_address_masked`, `revoked_at`, `expires_at`, `last_seen_at`, `created_at`, `updated_at`.
- `refresh_tokens`: `id`, `user_id`, `session_id` (FK -> `user_sessions.id`), `token_hash` (unique), `token_family_id`, `parent_token_id`, `is_revoked`, `revoked_at`, `used_at`, `expires_at`, `created_at`, `updated_at`. Supports reuse detection across the entire `token_family_id`.
- `password_reset_tokens`: `id`, `user_id`, `token_hash` (unique), `expires_at`, `used_at`, `created_at`, `updated_at`.
- `email_verification_tokens`: `id`, `user_id`, `token_hash` (unique), `expires_at`, `used_at`, `created_at`, `updated_at`.
- `user_consents`: `id`, `user_id`, `consent_type` (`privacy_policy | ai_image_processing | wellness_checkin | data_export`), `policy_version`, `granted`, `granted_at`, `revoked_at`, `created_at`, `updated_at`.
- `audit_logs`: `id`, `user_id` (nullable for failed anonymous logins), `action`, `resource_type`, `resource_id`, `status` (`success | failure | denied`), `ip_address_masked`, `metadata_json` (redacted), `created_at`.

## 2. User & AKG Profile (`2.2`)
- `user_profiles`: `id`, `user_id` (unique FK), `birth_year` / `age_years`, `biological_sex` (`male | female`), `activity_level` (`sedentary | light | moderate | active | very_active`), `is_pregnant`, `is_lactating`, `cooking_availability` (`none | minimal | moderate | full`), `max_cooking_minutes`, `timezone` (default `Asia/Jakarta`), `created_at`, `updated_at`.
- `anthropometric_records`: `id`, `user_id`, `weight_kg`, `height_cm`, `recorded_at`, `notes`, `created_at`, `updated_at`. Append-only historical log so past measurements are never silently overwritten.
- `lifestyle_profiles`: `id`, `user_id`, `sleep_hours_avg`, `study_workload_level`, `meals_per_day_target`, `created_at`, `updated_at`.
- `dietary_preferences`: `id`, `user_id`, `preference_code` (`halal | vegetarian | vegan | pescatarian | low_sugar | high_protein | ...`), `created_at`, `updated_at`.
- `food_allergies`: `id`, `user_id`, `allergen_code`, `allergen_name`, `severity` (`mild | moderate | severe | anaphylactic`), `created_at`, `updated_at`.
- `food_intolerances`: `id`, `user_id`, `intolerance_code`, `intolerance_name`, `created_at`, `updated_at`.
- `disliked_foods`: `id`, `user_id`, `food_id` (nullable FK -> `foods.id`), `keyword`, `created_at`, `updated_at`.
- `dietary_restrictions`: `id`, `user_id`, `restriction_code`, `description`, `created_at`, `updated_at`.
- `user_budgets`: `id`, `user_id`, `currency` (default `IDR`), `daily_budget`, `weekly_budget`, `is_active`, `effective_from`, `created_at`, `updated_at`.
- `user_activity_records`: `id`, `user_id`, `activity_type`, `duration_minutes`, `intensity`, `recorded_date`, `created_at`, `updated_at`.
- `akg_targets` (versioned computed targets): `id`, `user_id`, `akg_version` (e.g. `Permenkes-28-2019`), `demographic_snapshot_json`, `targets_json`, `is_current`, `calculated_at`, `created_at`, `updated_at`.

## 3. Food Catalog & TKPI (`2.3`)
- `dataset_versions`: `id`, `code` (e.g., `TKPI-2020`), `name`, `source_organization`, `license_note`, `is_official`, `released_at`, `created_at`, `updated_at`.
- `food_composition_sources`: `id`, `dataset_version_id`, `external_code`, `source_reference`, `notes`, `created_at`, `updated_at`.
- `food_categories`: `id`, `code`, `name_id`, `name_en`, `created_at`, `updated_at`.
- `foods`: `id`, `category_id`, `source_id`, `dataset_version_id`, `tkpi_code`, `name_id`, `name_en`, `edible_portion_pct`, `allergen_tags_json`, `dietary_tags_json`, `ingredient_data_complete`, `estimated_price_idr_per_100g`, `typical_prep_minutes`, `is_verified`, `created_at`, `updated_at`.
- `food_aliases`: `id`, `food_id`, `alias_name`, `language`, `created_at`, `updated_at`.
- `nutrient_definitions`: `id`, `code` (`energy_kcal`, `protein_g`, `carbs_g`, `fat_g`, `fiber_g`, `iron_mg`, `vitamin_c_mg`, `calcium_mg`, `zinc_mg`, `vitamin_a_mcg`, `sodium_mg`, `potassium_mg`), `name`, `unit`, `display_order`, `created_at`, `updated_at`.
- `food_nutrients`: `id`, `food_id`, `nutrient_id`, `amount_per_100g` (**nullable**, `NULL` = unavailable, never `0`), `source_id`, `dataset_version_id`, `data_quality_flag` (`measured | derived | unavailable`), `created_at`, `updated_at`. Unique(`food_id`, `nutrient_id`).
- `serving_units`: `id`, `code` (`gram`, `piring`, `mangkok`, `sendok_makan`, `potong`, `buah`, `gelas`, `bungkus`), `name_id`, `name_en`, `created_at`, `updated_at`.
- `food_unit_conversions`: `id`, `food_id`, `serving_unit_id`, `grams_per_unit`, `is_default`, `created_at`, `updated_at`.

## 4. Food Recognition (`2.4`)
- `food_scans`: `id`, `user_id`, `status` (`uploaded | queued | processing | completed | needs_review | confirmed | failed`), `meal_type`, `provider_name`, `model_version`, `failure_reason`, `idempotency_key`, `confirmed_meal_id` (nullable FK -> `meals.id`), `submitted_at`, `completed_at`, `confirmed_at`, `created_at`, `updated_at`.
- `scan_images`: `id`, `scan_id`, `user_id`, `object_key` (private bucket random key, never public URL), `content_type`, `size_bytes`, `width_px`, `height_px`, `sha256_hash`, `is_deleted`, `retention_until`, `created_at`, `updated_at`.
- `scan_results`: `id`, `scan_id`, `raw_schema_version`, `overall_confidence`, `requires_review`, `summary_json`, `warnings_json`, `created_at`, `updated_at`.
- `detected_food_items`: `id`, `scan_id`, `detected_name`, `matched_food_id` (nullable FK -> `foods.id`), `candidate_matches_json`, `identification_confidence`, `estimated_portion_grams`, `portion_uncertainty` (`low | medium | high`), `needs_user_confirmation`, `is_selected`, `user_corrected_food_id`, `user_corrected_grams`, `created_at`, `updated_at`.
- `detected_ingredients`: `id`, `detected_item_id`, `ingredient_name`, `matched_food_id`, `confidence`, `estimated_grams`, `created_at`, `updated_at`.
- `recognition_feedback`: `id`, `scan_id`, `user_id`, `detected_item_id`, `feedback_type` (`accepted | corrected_food | corrected_portion | rejected | missing_food`), `notes`, `created_at`, `updated_at`.

## 5. Daily Nutrition & Food Journal (`2.5`)
- `meals`: `id`, `user_id`, `meal_type` (`breakfast | lunch | dinner | snack`), `consumed_date`, `consumed_at`, `timezone`, `entry_source` (`manual | ai_scan`), `source_scan_id` (nullable unique FK -> `food_scans.id` to prevent duplicate scan submissions), `title`, `notes`, `is_deleted`, `created_at`, `updated_at`.
- `meal_items`: `id`, `meal_id`, `user_id`, `food_id` (FK -> `foods.id`), `serving_unit_id`, `quantity`, `portion_grams`, `portion_uncertainty`, `entry_source` (`manual | ai_scan`), `created_at`, `updated_at`.
- `meal_nutrition_snapshots`: `id`, `meal_id` (unique FK), `calculation_version`, `dataset_version_code`, `nutrients_json`, `missing_nutrients_json`, `completeness_ratio`, `calculated_at`, `created_at`, `updated_at`.
- `daily_nutrition_summaries`: `id`, `user_id`, `summary_date`, `timezone`, `akg_target_id`, `calculation_version`, `meal_count`, `totals_json`, `missing_nutrients_json`, `completeness_ratio`, `recalculated_at`, `created_at`, `updated_at`. Unique(`user_id`, `summary_date`).
- `nutrient_intake_records`: `id`, `daily_summary_id`, `user_id`, `summary_date`, `nutrient_code`, `intake_amount` (nullable), `unit`, `target_amount` (nullable), `remaining_amount` (nullable), `percent_of_target` (nullable), `has_missing_data`, `created_at`, `updated_at`.

## 6. Meal Planning & Budget (`2.6`)
- `meal_plans`: `id`, `user_id`, `title`, `start_date`, `end_date`, `target_daily_budget`, `currency`, `status` (`draft | active | archived`), `created_at`, `updated_at`.
- `planned_meals`: `id`, `meal_plan_id`, `user_id`, `plan_date`, `meal_type`, `estimated_cost_idr`, `notes`, `created_at`, `updated_at`.
- `planned_meal_items`: `id`, `planned_meal_id`, `food_id`, `serving_unit_id`, `quantity`, `portion_grams`, `estimated_cost_idr`, `created_at`, `updated_at`.
- `shopping_lists`: `id`, `user_id`, `meal_plan_id` (nullable), `title`, `status`, `created_at`, `updated_at`.
- `shopping_list_items`: `id`, `shopping_list_id`, `food_id`, `item_name`, `quantity_grams`, `estimated_cost_idr`, `is_purchased`, `created_at`, `updated_at`.
- `food_price_estimates`: `id`, `food_id`, `region_code`, `price_per_100g_idr`, `source_note`, `effective_date`, `created_at`, `updated_at`.
- `expense_records`: `id`, `user_id`, `expense_date`, `amount_idr`, `category`, `meal_id` (nullable), `notes`, `created_at`, `updated_at`.

## 7. Nutrition Recommendations (`2.7`)
- `nutrient_gap_snapshots`: `id`, `user_id`, `summary_date`, `akg_target_id`, `gaps_json`, `recorded_meal_count`, `data_disclaimer`, `created_at`, `updated_at`.
- `nutrient_synergy_rules`: `id`, `rule_code`, `rule_version`, `primary_nutrient`, `enhancer_nutrient`, `explanation_id`, `explanation_en`, `evidence_level`, `example_pairings_json`, `is_active`, `created_at`, `updated_at`.
- `nutrient_inhibitor_rules`: `id`, `rule_code`, `rule_version`, `target_nutrient`, `inhibitor_code`, `explanation_id`, `explanation_en`, `evidence_level`, `mitigation_tip`, `is_active`, `created_at`, `updated_at`.
- `food_recommendations`: `id`, `user_id`, `recommendation_date`, `target_nutrients_json`, `filters_applied_json`, `status`, `created_at`, `updated_at`.
- `recommendation_items`: `id`, `recommendation_id`, `food_id`, `suggested_grams`, `estimated_cost_idr`, `score`, `reason_summary`, `synergy_rule_codes_json`, `requires_allergy_review`, `review_reason`, `created_at`, `updated_at`.
- `recommendation_feedback`: `id`, `recommendation_id`, `recommendation_item_id`, `user_id`, `action` (`helpful | dismissed | cooked | too_expensive | disliked`), `created_at`, `updated_at`.

## 8. Stress Support (`2.8`)
- `mood_checkins`: `id`, `user_id`, `mood_state` (`calm | happy | tired | stressed | anxious | overwhelmed | low`), `stress_level` (1–5), `academic_workload` (1–5), `energy_level` (1–5, optional), `optional_note` (optional, strictly isolated, never sent to food AI providers), `safety_flag_triggered`, `created_at`, `updated_at`.
- `breathing_sessions`: `id`, `user_id`, `technique` (`box_4_4_4_4 | physiological_sigh | calm_4_7_8`), `planned_seconds`, `completed_seconds`, `completed`, `started_at`, `completed_at`, `created_at`, `updated_at`.
- `stress_support_recommendations`: `id`, `user_id`, `checkin_id`, `rule_code`, `rule_version`, `validation_message`, `supportive_actions_json`, `gentle_meal_suggestions_json`, `safety_escalation_json` (populated only when distress/crisis indicators exist), `llm_explanation_used`, `created_at`, `updated_at`.
- `wellness_activity_records`: `id`, `user_id`, `activity_type`, `duration_minutes`, `notes_redacted`, `recorded_at`, `created_at`, `updated_at`.
