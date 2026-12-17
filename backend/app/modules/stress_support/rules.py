from __future__ import annotations

import re
from dataclasses import dataclass

STRESS_RULES_VERSION = "stress-rules-v1.0"

_CRISIS_RE = re.compile(
    r"(self[- ]?harm|suicide|kill\s+myself|end\s+my\s+life|bunuh\s+diri|menyakiti\s+diri|"
    r"ingin\s+mati|tidak\s+ingin\s+hidup)",
    re.IGNORECASE,
)

BREATHING_PRESETS: dict[str, dict] = {
    "box_4_4_4_4": {
        "name": "Box Breathing (4-4-4-4)",
        "inhale_sec": 4,
        "hold_sec": 4,
        "exhale_sec": 4,
        "hold_empty_sec": 4,
        "default_seconds": 120,
    },
    "physiological_sigh": {
        "name": "Physiological Sigh",
        "inhale_sec": 3,
        "top_up_inhale_sec": 1,
        "exhale_sec": 6,
        "default_seconds": 90,
    },
    "calm_4_7_8": {
        "name": "4-7-8 Calming Breath",
        "inhale_sec": 4,
        "hold_sec": 7,
        "exhale_sec": 8,
        "default_seconds": 120,
    },
}


@dataclass(frozen=True)
class StressRuleOutput:
    rule_code: str
    rule_version: str
    validation_message: str
    supportive_actions: list[str]
    gentle_meal_suggestions: list[dict]
    recommended_breathing_preset: dict
    safety_flag_triggered: bool
    safety_escalation: dict | None


def detect_crisis_language(optional_note: str | None) -> bool:
    if not optional_note:
        return False
    return bool(_CRISIS_RE.search(optional_note))


def evaluate_stress_support_rules(
    mood_state: str,
    stress_level: int,
    academic_workload: int,
    energy_level: int | None,
    optional_note: str | None = None,
) -> StressRuleOutput:
    """Deterministic, non-diagnostic stress support rules engine."""
    crisis_detected = detect_crisis_language(optional_note)
    safety_escalation = None
    if crisis_detected:
        safety_escalation = {
            "urgent_support_recommended": True,
            "message": (
                "If you are feeling overwhelmed or thinking about harming yourself, please reach out "
                "right away to someone you trust or a professional support service. You do not have to "
                "carry this alone."
            ),
            "resources": [
                {
                    "name": "Layanan Konseling Darurat Kemenkes RI (Healing119)",
                    "contact": "119 ext. 8",
                    "country": "ID",
                },
                {
                    "name": "Unit Layanan Konseling Kampus / Profesional Kesehatan Jiwa Terdekat",
                    "contact": "Hubungi konselor atau IGD rumah sakit terdekat",
                    "country": "ID",
                },
            ],
            "non_diagnostic_notice": (
                "NutriBalance is not a clinical service and cannot diagnose or treat mental health conditions."
            ),
        }

    low_energy = energy_level is not None and energy_level <= 2
    high_stress = stress_level >= 4 or mood_state in {"stressed", "anxious", "overwhelmed"}
    high_workload = academic_workload >= 4

    if high_stress and high_workload:
        rule_code = "HIGH_STRESS_HIGH_WORKLOAD"
        validation = (
            "Menjalani deadline kuliah yang padat bersamaan dengan stres tinggi memang melelahkan. "
            "Mengambil jeda sebentar untuk menenangkan napas dan makan sesuatu yang hangat serta "
            "sederhana bisa membantumu mengatur ulang ritme."
        )
        actions = [
            "Coba jeda napas physiological sigh 90 detik atau box breathing 2 menit sebelum lanjut mengerjakan tugas.",
            "Pecah tugas berikutnya menjadi satu langkah kecil 15 menit agar terasa lebih ringan.",
            "Minum segelas air putih dan istirahatkan mata dari layar selama 5 menit.",
        ]
        meals = [
            {
                "suggestion": "Nasi Putih Hangat, Telur Rebus & Bayam",
                "rationale": "Karbohidrat dan protein sederhana yang mudah disiapkan tanpa banyak tenaga.",
                "match_tag": "Hangat & Praktis",
                "prep_minutes": 10,
                "ingredients": [
                    {"name": "Nasi Putih", "grams": 150},
                    {"name": "Telur Rebus", "grams": 60},
                    {"name": "Bayam Rebus", "grams": 100},
                ],
            },
            {
                "suggestion": "Pisang Ambon & Jeruk Manis",
                "rationale": "Camilan buah siap santap tanpa masak di sela jadwal kuliah yang padat.",
                "match_tag": "Tanpa Masak",
                "prep_minutes": 2,
                "ingredients": [
                    {"name": "Pisang Ambon", "grams": 100},
                    {"name": "Jeruk Manis", "grams": 100},
                ],
            },
        ]
        preset = BREATHING_PRESETS["physiological_sigh"]
    elif low_energy or mood_state == "tired":
        rule_code = "LOW_ENERGY_SUPPORT"
        validation = (
            "Energi yang sedang turun adalah sinyal untuk memelankan langkah hari ini. "
            "Asupan hangat yang teratur dan jeda istirahat singkat jauh lebih membantu daripada "
            "memaksakan diri."
        )
        actions = [
            "Cek kapan terakhir kali kamu minum air atau makan utama hari ini.",
            "Lakukan peregangan ringan atau jeda 10 menit jauh dari layar.",
            "Prioritaskan istirahat malam ini dibanding mengejar hal yang belum mendesak.",
        ]
        meals = [
            {
                "suggestion": "Nasi Putih, Tempe & Tumis Kangkung",
                "rationale": "Memberikan energi stabil dan protein nabati ramah kantong dengan persiapan singkat.",
                "match_tag": "Pulihkan Energi",
                "prep_minutes": 10,
                "ingredients": [
                    {"name": "Nasi Putih", "grams": 150},
                    {"name": "Tempe", "grams": 100},
                    {"name": "Kangkung", "grams": 100},
                ],
            },
            {
                "suggestion": "Susu Kedelai Hangat & Pisang",
                "rationale": "Ringan di perut saat terlalu lelah untuk mengunyah makanan berat.",
                "match_tag": "Ringan & Lembut",
                "prep_minutes": 3,
                "ingredients": [
                    {"name": "Susu Kedelai", "grams": 200},
                    {"name": "Pisang", "grams": 100},
                ],
            },
        ]
        preset = BREATHING_PRESETS["box_4_4_4_4"]
    elif mood_state == "low":
        rule_code = "LOW_MOOD_GENTLE_CARE"
        validation = (
            "Wajar sekali melewati hari yang terasa lebih berat. Langkah perawatan kecil—seperti "
            "menikmati makanan hangat atau bercerita dengan orang terdekat—bisa memberi rasa "
            "lebih tenang."
        )
        actions = [
            "Lakukan satu sesi napas 4-7-8 yang lembut untuk meredakan ketegangan tubuh.",
            "Pertimbangkan menghubungi teman, keluarga, atau orang yang kamu percaya untuk mengobrol santai.",
        ]
        meals = [
            {
                "suggestion": "Nasi Hangat, Ayam Panggang & Jeruk",
                "rationale": "Menu nyaman yang seimbang dan mudah didapat saat sedang kurang bersemangat.",
                "match_tag": "Menu Nyaman",
                "prep_minutes": 10,
                "ingredients": [
                    {"name": "Nasi Putih", "grams": 150},
                    {"name": "Ayam", "grams": 100},
                    {"name": "Jeruk", "grams": 100},
                ],
            },
            {
                "suggestion": "Tahu Kukus & Sayur Sop Hangat",
                "rationale": "Tekstur lembut dan kuah hangat yang menenangkan tanpa terasa berat.",
                "match_tag": "Hangat & Lembut",
                "prep_minutes": 10,
                "ingredients": [
                    {"name": "Tahu", "grams": 100},
                    {"name": "Sayur Sop", "grams": 150},
                ],
            },
        ]
        preset = BREATHING_PRESETS["calm_4_7_8"]
    else:
        rule_code = "STEADY_MAINTENANCE"
        validation = (
            "Terima kasih sudah meluangkan waktu mengecek kondisimu hari ini. Menjaga ritme makan "
            "yang teratur dan jeda singkat membantu mempertahankan suasana hati yang stabil."
        )
        actions = [
            "Pertahankan jadwal makan teratur di sela jam kuliah atau aktivitasmu.",
            "Gunakan jeda box breathing 2 menit di antara sesi belajar agar fokus tetap segar.",
        ]
        meals = [
            {
                "suggestion": "Nasi Merah, Ayam/Tempe & Sayur Tumis",
                "rationale": "Kombinasi seimbang karbohidrat kompleks, protein, dan serat untuk menjaga fokus.",
                "match_tag": "Seimbang & Segar",
                "prep_minutes": 15,
                "ingredients": [
                    {"name": "Nasi Merah", "grams": 150},
                    {"name": "Tempe", "grams": 100},
                    {"name": "Capcay", "grams": 120},
                ],
            },
            {
                "suggestion": "Pepaya & Jambu Biji Segar",
                "rationale": "Buah lokal kaya serat dan Vitamin C untuk menjaga kesegaran sepanjang hari.",
                "match_tag": "Segar Harian",
                "prep_minutes": 5,
                "ingredients": [
                    {"name": "Pepaya", "grams": 150},
                    {"name": "Jambu", "grams": 100},
                ],
            },
        ]
        preset = BREATHING_PRESETS["box_4_4_4_4"]

    return StressRuleOutput(
        rule_code=rule_code,
        rule_version=STRESS_RULES_VERSION,
        validation_message=validation,
        supportive_actions=actions,
        gentle_meal_suggestions=meals,
        recommended_breathing_preset=preset,
        safety_flag_triggered=crisis_detected,
        safety_escalation=safety_escalation,
    )
