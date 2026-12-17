from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.database.base import utcnow
from app.modules.budget.models import ExpenseRecord
from app.modules.food_journal.models import Meal
from app.modules.notifications.models import NotificationPreference, NotificationRecord
from app.modules.notifications.repository import NotificationRepository
from app.modules.notifications.schemas import (
    NotificationItemOut,
    NotificationListResponse,
    NotificationPreferencesOut,
    NotificationPreferencesUpdateRequest,
    NotificationReadAllResponse,
)
from app.modules.nutrition.models import NutrientIntakeRecord
from app.modules.profiles.models import UserBudget, UserProfile
from app.modules.stress_support.models import (
    BreathingSession,
    MoodCheckin,
    WellnessActivityRecord,
)
from app.modules.stress_support.service import DAILY_QUEST_DEFS

_WIB = timezone(timedelta(hours=7))

_NUTRIENT_TIPS: dict[str, tuple[str, str]] = {
    "iron_mg": (
        "Zat Besi",
        "Tempe, bayam, atau telur yang dipadukan dengan jeruk (Vitamin C) membantu penyerapan zat besi lebih optimal.",
    ),
    "fiber_g": (
        "Serat",
        "Tambahkan satu porsi sayur tumis, lalapan, pepaya, atau pisang di waktu makan berikutnya.",
    ),
    "protein_g": (
        "Protein",
        "Pilihan lokal hemat seperti telur rebus, tahu, tempe, atau ikan kembung bisa membantu melengkapinya.",
    ),
    "vitamin_c_mg": (
        "Vitamin C",
        "Jeruk manis, jambu biji, atau pepaya segar juga ikut membantu penyerapan zat besi nabati.",
    ),
    "calcium_mg": (
        "Kalsium",
        "Tahu, susu kedelai, bayam, atau ikan teri bisa menjadi pelengkap kalsium yang ramah kantong.",
    ),
}

_TRACKED_NUTRIENT_ORDER = ("iron_mg", "fiber_g", "protein_g", "vitamin_c_mg", "calcium_mg")


@dataclass(frozen=True)
class _CandidateNotification:
    dedupe_key: str
    category: str
    title: str
    body: str
    action_tab: str
    action_label: str


def _resolve_tz(tz_name: str | None) -> timezone | ZoneInfo:
    if not tz_name:
        return _WIB
    try:
        return ZoneInfo(tz_name)
    except Exception:
        return _WIB


def _format_idr(amount: float) -> str:
    return f"Rp{round(amount):,}".replace(",", ".")


def _serialize_item(rec: NotificationRecord) -> NotificationItemOut:
    created = rec.created_at
    if created.tzinfo is None:
        created = created.replace(tzinfo=UTC)
    read_at = rec.read_at
    if read_at is not None and read_at.tzinfo is None:
        read_at = read_at.replace(tzinfo=UTC)
    return NotificationItemOut(
        id=rec.id,
        channel=rec.channel,
        category=rec.category,
        title=rec.title,
        body=rec.body,
        action_tab=rec.action_tab or "beranda",
        action_label=rec.action_label,
        is_read=read_at is not None,
        read_at=read_at,
        created_at=created,
    )


def _serialize_prefs(pref: NotificationPreference | None) -> NotificationPreferencesOut:
    if pref is None:
        return NotificationPreferencesOut()
    return NotificationPreferencesOut.model_validate(pref)


class NotificationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = NotificationRepository(db)

    def _build_daily_candidates(
        self,
        user_id: uuid.UUID,
        prefs: NotificationPreferencesOut,
        now_utc: datetime,
    ) -> list[_CandidateNotification]:
        if not prefs.enabled:
            return []

        tz_name = self.db.scalar(
            select(UserProfile.timezone).where(UserProfile.user_id == user_id)
        )
        tz = _resolve_tz(tz_name)
        local_now = now_utc.astimezone(tz)
        today = local_now.date()
        today_str = today.isoformat()
        hour = local_now.hour
        start_of_today_utc = datetime.combine(today, time.min, tzinfo=tz).astimezone(UTC)

        candidates: list[_CandidateNotification] = []

        logged_meal_types = set(
            self.db.scalars(
                select(Meal.meal_type).where(
                    Meal.user_id == user_id,
                    Meal.consumed_date == today,
                    Meal.is_deleted.is_(False),
                )
            ).all()
        )
        main_meal_count = len(logged_meal_types & {"breakfast", "lunch", "dinner"})

        if prefs.meal_reminders:
            if main_meal_count >= 3:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"meal:complete:{today_str}",
                        category="meal",
                        title="Ritme makanmu hari ini terjaga",
                        body=(
                            "Kamu sudah mencatat 3 waktu makan utama hari ini. "
                            "Langkah konsisten kecil seperti ini sangat berarti untuk menjaga energimu."
                        ),
                        action_tab="profil",
                        action_label="Lihat Ringkasan Gizi",
                    )
                )
            elif 6 <= hour < 11 and "breakfast" not in logged_meal_types:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"meal:breakfast:{today_str}",
                        category="meal",
                        title="Sempatkan sarapan ringan pagi ini",
                        body=(
                            "Awali jadwalmu dengan asupan hangat dan sederhana agar fokus lebih stabil. "
                            "Kamu bisa mencatatnya kapan saja saat sudah sempat."
                        ),
                        action_tab="jurnal",
                        action_label="Catat Sarapan",
                    )
                )
            elif 11 <= hour < 16 and "lunch" not in logged_meal_types:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"meal:lunch:{today_str}",
                        category="meal",
                        title="Waktunya jeda untuk makan siang",
                        body=(
                            "Jika jadwal kuliahmu padat, pilih menu praktis yang mengandung karbohidrat dan protein. "
                            "Foto makananmu atau catat cepat di Jurnal Makanan."
                        ),
                        action_tab="jurnal",
                        action_label="Catat Makan Siang",
                    )
                )
            elif 17 <= hour < 22 and "dinner" not in logged_meal_types:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"meal:dinner:{today_str}",
                        category="meal",
                        title="Pengingat lembut: makan malam",
                        body=(
                            "Beri tubuhmu kesempatan memulihkan energi setelah beraktivitas hari ini. "
                            "Pilih porsi yang nyaman dan nikmati tanpa terburu-buru."
                        ),
                        action_tab="jurnal",
                        action_label="Catat Makan Malam",
                    )
                )
            elif not logged_meal_types:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"meal:first:{today_str}",
                        category="meal",
                        title="Belum ada catatan makanan hari ini",
                        body=(
                            "Tidak apa-apa jika baru sempat membuka aplikasi. "
                            "Mulai dari 1 waktu makan saja untuk memantau progres AKG 2019."
                        ),
                        action_tab="scan",
                        action_label="Cek Nutrisi Foto",
                    )
                )

        if prefs.nutrition_tips:
            if logged_meal_types:
                intake_rows = self.db.scalars(
                    select(NutrientIntakeRecord).where(
                        NutrientIntakeRecord.user_id == user_id,
                        NutrientIntakeRecord.summary_date == today,
                        NutrientIntakeRecord.nutrient_code.in_(_TRACKED_NUTRIENT_ORDER),
                        NutrientIntakeRecord.target_amount.is_not(None),
                        NutrientIntakeRecord.target_amount > 0,
                        NutrientIntakeRecord.percent_of_target.is_not(None),
                    )
                ).all()
                low_rows = [
                    r for r in intake_rows if r.percent_of_target is not None and r.percent_of_target < 60
                ]
                if low_rows:
                    lowest = min(low_rows, key=lambda r: float(r.percent_of_target or 0.0))
                    label, tip = _NUTRIENT_TIPS[lowest.nutrient_code]
                    pct = max(0, round(float(lowest.percent_of_target or 0.0)))
                    candidates.append(
                        _CandidateNotification(
                            dedupe_key=f"nutrition:gap:{today_str}",
                            category="nutrition",
                            title=f"Lengkapi {label} di menu berikutnya",
                            body=(
                                f"Kontribusi {label.lower()} hari ini baru sekitar {pct}% dari estimasi target harianmu. "
                                f"{tip}"
                            ),
                            action_tab="profil",
                            action_label="Lihat Rekomendasi",
                        )
                    )
            else:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"nutrition:synergy:{today_str}",
                        category="nutrition",
                        title="Tips sinergi: Zat Besi + Vitamin C",
                        body=(
                            "Memadukan pangan nabati seperti tempe atau bayam dengan jeruk atau jambu biji "
                            "membantu penyerapan zat besi secara alami."
                        ),
                        action_tab="planner",
                        action_label="Susun Menu Hemat",
                    )
                )

        if prefs.mood_reminders:
            has_checkin_today = (
                self.db.scalar(
                    select(MoodCheckin.id)
                    .where(
                        MoodCheckin.user_id == user_id,
                        MoodCheckin.created_at >= start_of_today_utc,
                    )
                    .limit(1)
                )
                is not None
            )
            if not has_checkin_today:
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"mood:checkin:{today_str}",
                        category="mood",
                        title="Apa kabarmu hari ini?",
                        body=(
                            "Luangkan 30 detik untuk cek suasana hati dan beban kuliahmu. "
                            "NutriBalance akan membantu menyesuaikan ide menu yang lebih nyaman."
                        ),
                        action_tab="tenang",
                        action_label="Cek Kondisi",
                    )
                )

        if prefs.quest_reminders:
            completed_today_types = set(
                self.db.scalars(
                    select(WellnessActivityRecord.activity_type).where(
                        WellnessActivityRecord.user_id == user_id,
                        WellnessActivityRecord.recorded_at >= start_of_today_utc,
                        WellnessActivityRecord.activity_type.like("quest:%"),
                    )
                ).all()
            )
            has_breath_today = (
                self.db.scalar(
                    select(BreathingSession.id)
                    .where(
                        BreathingSession.user_id == user_id,
                        BreathingSession.completed.is_(True),
                        BreathingSession.started_at >= start_of_today_utc,
                    )
                    .limit(1)
                )
                is not None
            )
            remaining_quests = [
                q
                for q in DAILY_QUEST_DEFS
                if f"quest:{q['code']}" not in completed_today_types
                and not (q["code"] == "daily_breath_1min" and has_breath_today)
            ]
            if remaining_quests and len(remaining_quests) == len(DAILY_QUEST_DEFS):
                next_q = remaining_quests[0]
                candidates.append(
                    _CandidateNotification(
                        dedupe_key=f"quest:daily:{today_str}",
                        category="quest",
                        title="Misi ringan untuk Taman Keseimbangan",
                        body=(
                            f"Ada {len(remaining_quests)} misi harian yang bisa kamu coba santai hari ini, "
                            f"seperti \"{next_q['title']}\"."
                        ),
                        action_tab="tenang",
                        action_label="Buka Ruang Tenang",
                    )
                )

        if prefs.budget_reminders:
            active_budget = self.db.scalar(
                select(UserBudget.daily_budget)
                .where(
                    UserBudget.user_id == user_id,
                    UserBudget.is_active.is_(True),
                    UserBudget.daily_budget.is_not(None),
                    UserBudget.daily_budget > 0,
                )
                .order_by(UserBudget.effective_from.desc(), UserBudget.created_at.desc())
                .limit(1)
            )
            if active_budget is not None and active_budget > 0:
                spent_today = float(
                    self.db.scalar(
                        select(func.coalesce(func.sum(ExpenseRecord.amount_idr), 0.0)).where(
                            ExpenseRecord.user_id == user_id,
                            ExpenseRecord.expense_date == today,
                        )
                    )
                    or 0.0
                )
                if spent_today >= float(active_budget) * 0.85:
                    candidates.append(
                        _CandidateNotification(
                            dedupe_key=f"budget:near:{today_str}",
                            category="budget",
                            title="Pengeluaran mendekati anggaran harian",
                            body=(
                                f"Kamu sudah mencatat {_format_idr(spent_today)} dari anggaran harian "
                                f"{_format_idr(float(active_budget))}. Intip ide menu lokal hemat di Perencana Menu."
                            ),
                            action_tab="progres",
                            action_label="Lihat Anggaran",
                        )
                    )

        return candidates

    def _sync_daily_notifications(
        self, user_id: uuid.UUID, prefs: NotificationPreferencesOut
    ) -> None:
        now_utc = utcnow()
        candidates = self._build_daily_candidates(user_id, prefs, now_utc)
        if not candidates:
            return

        existing_keys = self.repo.get_existing_dedupe_keys(
            user_id, [c.dedupe_key for c in candidates]
        )
        missing = [c for c in candidates if c.dedupe_key not in existing_keys]
        if not missing:
            return

        inserted = False
        # Space timestamps by 1 second so ordering stays deterministic newest-first
        base_ts = now_utc - timedelta(seconds=len(missing))
        for idx, cand in enumerate(missing):
            ts = base_ts + timedelta(seconds=len(missing) - idx)
            record = NotificationRecord(
                user_id=user_id,
                channel="in_app",
                category=cand.category,
                title=cand.title,
                body=cand.body,
                dedupe_key=cand.dedupe_key,
                action_tab=cand.action_tab,
                action_label=cand.action_label,
                is_dismissed=False,
                created_at=ts,
                updated_at=ts,
            )
            try:
                with self.db.begin_nested():
                    self.db.add(record)
                    self.db.flush()
                inserted = True
            except IntegrityError:
                # Concurrent request already inserted this dedupe_key
                continue

        if inserted:
            self.db.commit()

    def list_notifications(
        self, user_id: uuid.UUID, limit: int = 30, sync: bool = True
    ) -> NotificationListResponse:
        pref_row = self.repo.get_preferences(user_id)
        prefs = _serialize_prefs(pref_row)
        if sync:
            self._sync_daily_notifications(user_id, prefs)
        records = self.repo.list_active(user_id, limit=limit)
        unread_count = self.repo.count_unread(user_id)
        return NotificationListResponse(
            items=[_serialize_item(r) for r in records],
            unread_count=unread_count,
            preferences=prefs,
        )

    def mark_read(self, user_id: uuid.UUID, notification_id: uuid.UUID) -> NotificationItemOut:
        record = self.repo.get_active_by_id(user_id, notification_id)
        if record is None:
            raise NotFoundError("Notification was not found.")
        if record.read_at is None:
            record.read_at = utcnow()
            record.updated_at = record.read_at
            self.db.commit()
            self.db.refresh(record)
        return _serialize_item(record)

    def mark_all_read(self, user_id: uuid.UUID) -> NotificationReadAllResponse:
        updated_count = self.repo.mark_all_read(user_id, utcnow())
        self.db.commit()
        return NotificationReadAllResponse(updated_count=updated_count, unread_count=0)

    def dismiss_notification(self, user_id: uuid.UUID, notification_id: uuid.UUID) -> None:
        record = self.repo.get_active_by_id(user_id, notification_id)
        if record is None:
            raise NotFoundError("Notification was not found.")
        record.is_dismissed = True
        if record.read_at is None:
            record.read_at = utcnow()
        record.updated_at = utcnow()
        self.db.commit()

    def get_preferences(self, user_id: uuid.UUID) -> NotificationPreferencesOut:
        return _serialize_prefs(self.repo.get_preferences(user_id))

    def update_preferences(
        self, user_id: uuid.UUID, payload: NotificationPreferencesUpdateRequest
    ) -> NotificationPreferencesOut:
        pref = self.repo.get_or_create_preferences(user_id)
        for field_name in (
            "enabled",
            "meal_reminders",
            "nutrition_tips",
            "mood_reminders",
            "quest_reminders",
            "budget_reminders",
        ):
            val = getattr(payload, field_name)
            if val is not None:
                setattr(pref, field_name, val)
        pref.updated_at = utcnow()
        self.db.commit()
        self.db.refresh(pref)
        return _serialize_prefs(pref)
