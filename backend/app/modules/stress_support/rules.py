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
            "Carrying heavy academic deadlines alongside high stress is genuinely exhausting. "
            "Taking a brief pause to steady your breathing and eat something simple can help you reset."
        )
        actions = [
            "Try a 90-second physiological sigh or 2-minute box breathing session before returning to tasks.",
            "Break the next assignment into one 15-minute micro-step instead of looking at the whole backlog.",
            "Drink a glass of water and step away from your screen for 5 minutes.",
        ]
        meals = [
            {
                "suggestion": "Warm, low-effort balanced plate (e.g., Nasi Putih + Telur Rebus + Sayur Bayam)",
                "rationale": "Simple, steady carbohydrates and protein without heavy cooking effort.",
            },
            {
                "suggestion": "Pisang Ambon or Jeruk Manis as a quick study snack",
                "rationale": "Zero-prep fruit option to stay nourished between study blocks.",
            },
        ]
        preset = BREATHING_PRESETS["physiological_sigh"]
    elif low_energy or mood_state == "tired":
        rule_code = "LOW_ENERGY_SUPPORT"
        validation = (
            "Feeling low on energy is a signal to be gentle with your pace today. "
            "Small, regular nourishment and rest breaks matter more than pushing harder."
        )
        actions = [
            "Check when you last drank water or ate a regular meal.",
            "Take a short stretch or gentle 10-minute break away from intense screens.",
            "Prioritize rest tonight over perfection on low-priority tasks.",
        ]
        meals = [
            {
                "suggestion": "Tempe + Nasi Putih + Tumis Kangkung or warm soup",
                "rationale": "Provides steady energy and iron-rich plant options with minimal prep.",
            },
        ]
        preset = BREATHING_PRESETS["box_4_4_4_4"]
    elif mood_state == "low":
        rule_code = "LOW_MOOD_GENTLE_CARE"
        validation = (
            "It is okay to have heavier days. Small acts of care—like eating a warm meal or "
            "talking with a friend—can offer steady support."
        )
        actions = [
            "Complete one gentle breathing cycle (4-7-8) to unwind physical tension.",
            "Consider reaching out to a friend, family member, or campus counselor for a casual chat.",
        ]
        meals = [
            {
                "suggestion": "Simple comfort meal with protein and fruit (e.g., Dada Ayam Panggang + Nasi + Jeruk)",
                "rationale": "Easy-to-assemble balanced nourishment when motivation is low.",
            },
        ]
        preset = BREATHING_PRESETS["calm_4_7_8"]
    else:
        rule_code = "STEADY_MAINTENANCE"
        validation = (
            "Thanks for checking in with yourself today. Keeping track of stress and meals "
            "supports steady habits across busy weeks."
        )
        actions = [
            "Keep regular meal timings during study hours.",
            "Use a quick 2-minute box breathing break between study sessions to stay grounded.",
        ]
        meals = [
            {
                "suggestion": "Balanced regular meal with staple, protein, vegetable, and fruit",
                "rationale": "Maintains steady energy across the day.",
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
