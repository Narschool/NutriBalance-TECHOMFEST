from __future__ import annotations

import uuid

try:
    from datetime import UTC
except ImportError:  # pragma: no cover - Python < 3.11 fallback
    from datetime import timezone as UTC
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.pipelines.stress_explanation import generate_stress_explanation
from app.ai.schemas.explanation import StressExplanationInput
from app.core.exceptions import NotFoundError
from app.modules.stress_support.models import (
    BreathingSession,
    MoodCheckin,
    StressSupportRecommendation,
    WellnessActivityRecord,
)
from app.modules.stress_support.rules import (
    BREATHING_PRESETS,
    evaluate_stress_support_rules,
)
from app.modules.stress_support.schemas import (
    BadgeItemOut,
    BreathingSessionCreateRequest,
    BreathingSessionResponse,
    MoodCheckinCreateRequest,
    MoodCheckinResponse,
    MoodCheckinUpdateRequest,
    NourishQuestSummaryResponse,
    QuestItemOut,
    StressSupportRecommendationOut,
)

DAILY_QUEST_DEFS = [
    {
        "code": "daily_veggie_lunch",
        "period": "daily",
        "title": "Tambah 1 porsi sayuran di makan siang",
        "description": "Contoh: tumis bayam, kangkung, atau lalapan.",
        "badge_code": "green_explorer",
        "badge_title": "Penjelajah Hijau",
        "points": 1,
    },
    {
        "code": "daily_iron_vitc",
        "period": "daily",
        "title": "Padukan zat besi + Vitamin C",
        "description": "Kombinasikan tempe/bayam dengan jeruk segar.",
        "badge_code": "iron_optimizer",
        "badge_title": "Pengoptimal Zat Besi",
        "points": 1,
    },
    {
        "code": "daily_breath_1min",
        "period": "daily",
        "title": "Latihan napas sadar 1 menit",
        "description": "Ambil jeda tenang sebelum makan atau belajar.",
        "badge_code": "mindful_breath",
        "badge_title": "Napas Sadar",
        "points": 1,
    },
]

WEEKLY_QUEST_DEFS = [
    {
        "code": "weekly_mindful_3x",
        "period": "weekly",
        "title": "3x Jeda Napas Sebelum Makan",
        "description": "Latih pernapasan tenang minimal 3 kali minggu ini.",
        "badge_code": "mindful_breath",
        "badge_title": "Napas Sadar",
        "points": 2,
    },
    {
        "code": "weekly_mood_checkin",
        "period": "weekly",
        "title": "Refleksi Mood & Beban Kuliah",
        "description": "Lakukan check-in stres untuk menyesuaikan menu nyaman.",
        "badge_code": "self_care_friend",
        "badge_title": "Sahabat Diri",
        "points": 2,
    },
    {
        "code": "weekly_budget_plan",
        "period": "weekly",
        "title": "Menu Seimbang Ramah Kantong",
        "description": "Susun 1 rencana makan hemat sesuai target AKG 2019.",
        "badge_code": "smart_planner",
        "badge_title": "Perencana Cermat",
        "points": 2,
    },
]

BADGE_DEFS = [
    {
        "code": "green_explorer",
        "title": "Penjelajah Hijau",
        "description": "Menambahkan sayuran segar ke menu harian.",
    },
    {
        "code": "iron_optimizer",
        "title": "Pengoptimal Zat Besi",
        "description": "Memadukan zat besi nabati dengan Vitamin C.",
    },
    {
        "code": "mindful_breath",
        "title": "Napas Sadar",
        "description": "Menyelesaikan sesi latihan napas sadar 1 menit.",
    },
    {
        "code": "self_care_friend",
        "title": "Sahabat Diri",
        "description": "Melakukan check-in kondisi emosional & stres.",
    },
    {
        "code": "smart_planner",
        "title": "Perencana Cermat",
        "description": "Menyusun rencana menu gizi ramah anggaran.",
    },
]


class StressSupportService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def create_checkin(self, user_id: uuid.UUID, payload: MoodCheckinCreateRequest) -> MoodCheckinResponse:
        rule_out = evaluate_stress_support_rules(
            mood_state=payload.mood_state,
            stress_level=payload.stress_level,
            academic_workload=payload.academic_workload,
            energy_level=payload.energy_level,
            optional_note=payload.optional_note,
        )

        checkin = MoodCheckin(
            user_id=user_id,
            mood_state=payload.mood_state,
            stress_level=payload.stress_level,
            academic_workload=payload.academic_workload,
            energy_level=payload.energy_level,
            optional_note=payload.optional_note,
            safety_flag_triggered=rule_out.safety_flag_triggered,
        )
        self.db.add(checkin)
        self.db.flush()

        # Never send personal optional_note to external LLM
        exp = generate_stress_explanation(
            StressExplanationInput(
                rule_code=rule_out.rule_code,
                mood_state=payload.mood_state,
                stress_level=payload.stress_level,
                academic_workload=payload.academic_workload,
                base_validation_message=rule_out.validation_message,
                supportive_actions=rule_out.supportive_actions,
            )
        )

        rec = StressSupportRecommendation(
            user_id=user_id,
            checkin_id=checkin.id,
            rule_code=rule_out.rule_code,
            rule_version=rule_out.rule_version,
            validation_message=exp.explanation_text,
            supportive_actions_json=rule_out.supportive_actions,
            gentle_meal_suggestions_json=rule_out.gentle_meal_suggestions,
            safety_escalation_json=rule_out.safety_escalation,
            llm_explanation_used=exp.used_llm,
        )
        self.db.add(rec)
        self.db.commit()

        return MoodCheckinResponse(
            id=checkin.id,
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
            safety_flag_triggered=checkin.safety_flag_triggered,
            created_at=checkin.created_at,
            support=StressSupportRecommendationOut(
                rule_code=rec.rule_code,
                rule_version=rec.rule_version,
                validation_message=rec.validation_message,
                supportive_actions=rec.supportive_actions_json,
                gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                safety_escalation=rec.safety_escalation_json,
                llm_explanation_used=rec.llm_explanation_used,
            ),
        )

    def update_checkin(
        self,
        user_id: uuid.UUID,
        checkin_id: uuid.UUID,
        payload: MoodCheckinUpdateRequest,
    ) -> MoodCheckinResponse:
        checkin = self.db.scalar(
            select(MoodCheckin).where(
                MoodCheckin.id == checkin_id,
                MoodCheckin.user_id == user_id,
            )
        )
        if checkin is None:
            raise NotFoundError("Mood check-in not found.")

        if payload.mood_state is not None:
            checkin.mood_state = payload.mood_state
        if payload.stress_level is not None:
            checkin.stress_level = payload.stress_level
        if payload.academic_workload is not None:
            checkin.academic_workload = payload.academic_workload
        if "energy_level" in payload.model_fields_set:
            checkin.energy_level = payload.energy_level
        if "optional_note" in payload.model_fields_set:
            checkin.optional_note = payload.optional_note

        rule_out = evaluate_stress_support_rules(
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
        )
        checkin.safety_flag_triggered = rule_out.safety_flag_triggered

        exp = generate_stress_explanation(
            StressExplanationInput(
                rule_code=rule_out.rule_code,
                mood_state=checkin.mood_state,
                stress_level=checkin.stress_level,
                academic_workload=checkin.academic_workload,
                base_validation_message=rule_out.validation_message,
                supportive_actions=rule_out.supportive_actions,
            )
        )

        rec = self.db.scalar(
            select(StressSupportRecommendation).where(
                StressSupportRecommendation.checkin_id == checkin.id,
                StressSupportRecommendation.user_id == user_id,
            )
        )
        if rec is None:
            rec = StressSupportRecommendation(
                user_id=user_id,
                checkin_id=checkin.id,
                rule_code=rule_out.rule_code,
                rule_version=rule_out.rule_version,
                validation_message=exp.explanation_text,
                supportive_actions_json=rule_out.supportive_actions,
                gentle_meal_suggestions_json=rule_out.gentle_meal_suggestions,
                safety_escalation_json=rule_out.safety_escalation,
                llm_explanation_used=exp.used_llm,
            )
            self.db.add(rec)
        else:
            rec.rule_code = rule_out.rule_code
            rec.rule_version = rule_out.rule_version
            rec.validation_message = exp.explanation_text
            rec.supportive_actions_json = rule_out.supportive_actions
            rec.gentle_meal_suggestions_json = rule_out.gentle_meal_suggestions
            rec.safety_escalation_json = rule_out.safety_escalation
            rec.llm_explanation_used = exp.used_llm

        self.db.commit()
        return MoodCheckinResponse(
            id=checkin.id,
            mood_state=checkin.mood_state,
            stress_level=checkin.stress_level,
            academic_workload=checkin.academic_workload,
            energy_level=checkin.energy_level,
            optional_note=checkin.optional_note,
            safety_flag_triggered=checkin.safety_flag_triggered,
            created_at=checkin.created_at,
            support=StressSupportRecommendationOut(
                rule_code=rec.rule_code,
                rule_version=rec.rule_version,
                validation_message=rec.validation_message,
                supportive_actions=rec.supportive_actions_json,
                gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                safety_escalation=rec.safety_escalation_json,
                llm_explanation_used=rec.llm_explanation_used,
            ),
        )

    def delete_checkin(self, user_id: uuid.UUID, checkin_id: uuid.UUID) -> None:
        checkin = self.db.scalar(
            select(MoodCheckin).where(
                MoodCheckin.id == checkin_id,
                MoodCheckin.user_id == user_id,
            )
        )
        if checkin is None:
            raise NotFoundError("Mood check-in not found.")
        self.db.delete(checkin)
        self.db.commit()

    def list_checkins(self, user_id: uuid.UUID, limit: int = 20, offset: int = 0) -> list[MoodCheckinResponse]:
        rows = list(
            self.db.scalars(
                select(MoodCheckin)
                .where(MoodCheckin.user_id == user_id)
                .order_by(MoodCheckin.created_at.desc())
                .limit(limit)
                .offset(offset)
            ).all()
        )
        results: list[MoodCheckinResponse] = []
        for row in rows:
            rec = self.db.scalar(
                select(StressSupportRecommendation).where(StressSupportRecommendation.checkin_id == row.id)
            )
            results.append(
                MoodCheckinResponse(
                    id=row.id,
                    mood_state=row.mood_state,
                    stress_level=row.stress_level,
                    academic_workload=row.academic_workload,
                    energy_level=row.energy_level,
                    optional_note=row.optional_note,
                    safety_flag_triggered=row.safety_flag_triggered,
                    created_at=row.created_at,
                    support=(
                        StressSupportRecommendationOut(
                            rule_code=rec.rule_code,
                            rule_version=rec.rule_version,
                            validation_message=rec.validation_message,
                            supportive_actions=rec.supportive_actions_json,
                            gentle_meal_suggestions=rec.gentle_meal_suggestions_json,
                            safety_escalation=rec.safety_escalation_json,
                            llm_explanation_used=rec.llm_explanation_used,
                        )
                        if rec
                        else None
                    ),
                )
            )
        return results

    def get_latest_recommendations(self, user_id: uuid.UUID) -> dict:
        latest = self.db.scalar(
            select(StressSupportRecommendation)
            .where(StressSupportRecommendation.user_id == user_id)
            .order_by(StressSupportRecommendation.created_at.desc())
            .limit(1)
        )
        return {
            "latest_support": (
                StressSupportRecommendationOut(
                    rule_code=latest.rule_code,
                    rule_version=latest.rule_version,
                    validation_message=latest.validation_message,
                    supportive_actions=latest.supportive_actions_json,
                    gentle_meal_suggestions=latest.gentle_meal_suggestions_json,
                    safety_escalation=latest.safety_escalation_json,
                    llm_explanation_used=latest.llm_explanation_used,
                )
                if latest
                else None
            ),
            "breathing_presets": BREATHING_PRESETS,
        }

    def log_breathing_session(
        self, user_id: uuid.UUID, payload: BreathingSessionCreateRequest
    ) -> BreathingSessionResponse:
        now = datetime.now(UTC)
        session = BreathingSession(
            user_id=user_id,
            technique=payload.technique,
            planned_seconds=payload.planned_seconds,
            completed_seconds=payload.completed_seconds,
            completed=payload.completed,
            started_at=now,
            completed_at=now if payload.completed else None,
        )
        self.db.add(session)
        self.db.add(
            WellnessActivityRecord(
                user_id=user_id,
                activity_type=f"breathing:{payload.technique}",
                duration_minutes=max(1, payload.completed_seconds // 60),
                recorded_at=now,
            )
        )
        self.db.commit()
        return BreathingSessionResponse.model_validate(session)

    def get_quest_summary(self, user_id: uuid.UUID) -> NourishQuestSummaryResponse:
        now = datetime.now(UTC)
        today = now.date()

        activities = list(
            self.db.scalars(
                select(WellnessActivityRecord)
                .where(WellnessActivityRecord.user_id == user_id)
                .order_by(WellnessActivityRecord.recorded_at.desc())
            ).all()
        )
        completed_breaths = list(
            self.db.scalars(
                select(BreathingSession).where(
                    BreathingSession.user_id == user_id,
                    BreathingSession.completed.is_(True),
                )
            ).all()
        )
        checkins_count = len(list(self.db.scalars(select(MoodCheckin).where(MoodCheckin.user_id == user_id)).all()))

        quest_records = [a for a in activities if a.activity_type.startswith("quest:")]
        completed_today_map: dict[str, datetime] = {}
        completed_all_map: dict[str, datetime] = {}
        for rec in quest_records:
            q_code = rec.activity_type.split(":", 1)[1]
            if q_code not in completed_all_map:
                completed_all_map[q_code] = rec.recorded_at
            rec_date = rec.recorded_at.date() if rec.recorded_at else today
            if rec_date == today and q_code not in completed_today_map:
                completed_today_map[q_code] = rec.recorded_at

        # Breathing sessions today automatically satisfy 1-min breathing quest
        breath_today = next(
            (b.completed_at or b.started_at for b in completed_breaths if b.started_at.date() == today),
            None,
        )
        if breath_today and "daily_breath_1min" not in completed_today_map:
            completed_today_map["daily_breath_1min"] = breath_today
            completed_all_map.setdefault("daily_breath_1min", breath_today)

        daily_items: list[QuestItemOut] = []
        for qdef in DAILY_QUEST_DEFS:
            done_at = completed_today_map.get(qdef["code"])
            daily_items.append(
                QuestItemOut(
                    code=qdef["code"],
                    period=qdef["period"],
                    title=qdef["title"],
                    description=qdef["description"],
                    badge_title=qdef["badge_title"],
                    points=qdef["points"],
                    completed=done_at is not None,
                    completed_at=done_at,
                )
            )

        weekly_items: list[QuestItemOut] = []
        for qdef in WEEKLY_QUEST_DEFS:
            done_at = completed_all_map.get(qdef["code"])
            if qdef["code"] == "weekly_mindful_3x" and len(completed_breaths) >= 3 and not done_at:
                done_at = now
            if qdef["code"] == "weekly_mood_checkin" and checkins_count >= 1 and not done_at:
                done_at = now
            weekly_items.append(
                QuestItemOut(
                    code=qdef["code"],
                    period=qdef["period"],
                    title=qdef["title"],
                    description=qdef["description"],
                    badge_title=qdef["badge_title"],
                    points=qdef["points"],
                    completed=done_at is not None,
                    completed_at=done_at,
                )
            )

        # Sprout count combines completed quests + breathing sessions (starting base 1 leaf minimum or earned)
        earned_points = len(completed_breaths) + sum(q.points for q in [*daily_items, *weekly_items] if q.completed)
        sprout_points = max(1, earned_points)
        if sprout_points >= 6:
            stage_title = f"Taman: Rindang Seimbang ({sprout_points} Daun)"
        elif sprout_points >= 3:
            stage_title = f"Taman: Tunas Segar ({sprout_points} Daun)"
        else:
            stage_title = f"Taman: Benih Tumbuh ({sprout_points} Daun)"

        unlocked_badges: set[str] = set()
        for qdef in [*DAILY_QUEST_DEFS, *WEEKLY_QUEST_DEFS]:
            if qdef["code"] in completed_all_map:
                unlocked_badges.add(qdef["badge_code"])
        if len(completed_breaths) >= 1:
            unlocked_badges.add("mindful_breath")
        if checkins_count >= 1:
            unlocked_badges.add("self_care_friend")

        badges = [
            BadgeItemOut(
                code=b["code"],
                title=b["title"],
                description=b["description"],
                unlocked=b["code"] in unlocked_badges,
            )
            for b in BADGE_DEFS
        ]

        latest_rec = self.db.scalar(
            select(StressSupportRecommendation)
            .where(StressSupportRecommendation.user_id == user_id)
            .order_by(StressSupportRecommendation.created_at.desc())
            .limit(1)
        )
        if latest_rec and latest_rec.gentle_meal_suggestions_json:
            first_meal = latest_rec.gentle_meal_suggestions_json[0]
            recommended_meal = {
                "title": first_meal.get("suggestion", "Oat Pisang Hangat & Teh Jahe"),
                "subtitle": first_meal.get("rationale", "Lembut di perut, kaya triptofan & magnesium."),
                "rule_code": latest_rec.rule_code,
            }
        else:
            recommended_meal = {
                "title": "Oat Pisang Hangat & Teh Jahe",
                "subtitle": "Lembut di perut, kaya triptofan & magnesium.",
                "rule_code": "COMFORT_DEFAULT",
            }

        return NourishQuestSummaryResponse(
            sprout_points=sprout_points,
            garden_stage_title=stage_title,
            breathing_sessions_count=len(completed_breaths),
            daily_quests=daily_items,
            weekly_quests=weekly_items,
            badges=badges,
            recommended_stress_meal=recommended_meal,
        )

    def complete_quest(self, user_id: uuid.UUID, quest_code: str) -> NourishQuestSummaryResponse:
        valid_codes = {q["code"] for q in [*DAILY_QUEST_DEFS, *WEEKLY_QUEST_DEFS]}
        if quest_code not in valid_codes:
            raise NotFoundError(f"Quest '{quest_code}' not found.")

        now = datetime.now(UTC)
        today = now.date()
        existing = list(
            self.db.scalars(
                select(WellnessActivityRecord).where(
                    WellnessActivityRecord.user_id == user_id,
                    WellnessActivityRecord.activity_type == f"quest:{quest_code}",
                )
            ).all()
        )
        already_today = any(rec.recorded_at and rec.recorded_at.date() == today for rec in existing)
        if not already_today:
            self.db.add(
                WellnessActivityRecord(
                    user_id=user_id,
                    activity_type=f"quest:{quest_code}",
                    duration_minutes=2,
                    notes_redacted="Nourish Quest completed",
                    recorded_at=now,
                )
            )
            self.db.commit()
        return self.get_quest_summary(user_id)
