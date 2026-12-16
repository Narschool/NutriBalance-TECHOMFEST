from __future__ import annotations

import re
from difflib import SequenceMatcher

from sqlalchemy.orm import Session

from app.modules.food_catalog.repository import FoodCatalogRepository

# Hanya skor di atas ambang ini yang dianggap "cocok kuat" dan boleh
# di-auto-match ke TKPI. Di bawahnya, kandidat tetap ditampilkan untuk
# koreksi manual pengguna dan nama deteksi asli AI tidak diubah paksa.
AUTO_MATCH_MIN_SCORE = 0.72
# Ambang minimum agar sebuah pangan masuk daftar kandidat sama sekali.
CANDIDATE_MIN_SCORE = 0.45

# Sinonim lazim makanan Indonesia & nama Inggris VLM -> kata kunci TKPI.
# Dipakai sebagai kandidat tambahan, bukan pengganti nama asli AI.
_SYNONYM_EXPANSIONS: dict[str, list[str]] = {
    "nasi goreng": ["nasi goreng telur"],
    "fried rice": ["nasi goreng telur"],
    "white rice": ["nasi putih"],
    "steamed rice": ["nasi putih"],
    "plain rice": ["nasi putih"],
    "red rice": ["nasi merah kukus"],
    "coconut rice": ["nasi uduk"],
    "telur mata sapi": ["telur ceplok"],
    "telur ceplok": ["telur ceplok"],
    "telur goreng": ["telur ceplok"],
    "fried egg": ["telur ceplok"],
    "sunny side up": ["telur ceplok"],
    "boiled egg": ["telur ayam rebus"],
    "omelette": ["telur dadar"],
    "omelet": ["telur dadar"],
    "scrambled egg": ["telur dadar"],
    "ayam goreng": ["ayam goreng kampung"],
    "fried chicken": ["ayam goreng kampung"],
    "crispy chicken": ["ayam goreng kampung"],
    "ayam bakar": ["ayam bakar kecap"],
    "grilled chicken": ["dada ayam panggang", "ayam bakar kecap"],
    "roasted chicken": ["dada ayam panggang"],
    "timun": ["mentimun segar"],
    "mentimun": ["mentimun segar"],
    "cucumber": ["mentimun segar"],
    "selada": ["daun selada segar"],
    "lettuce": ["daun selada segar"],
    "kerupuk": ["kerupuk putih"],
    "crackers": ["kerupuk putih"],
    "tomat": ["tomat segar"],
    "tomato": ["tomat segar"],
    "wortel": ["wortel segar"],
    "carrot": ["wortel segar"],
    "acar": ["mentimun segar", "wortel segar"],
    "sambal": ["sambal terasi"],
    "chili sauce": ["sambal terasi"],
    "chili paste": ["sambal terasi"],
    "chilli sauce": ["sambal terasi"],
    "chilli paste": ["sambal terasi"],
    "red sauce": ["sambal terasi"],
    "hot sauce": ["sambal terasi"],
    "fried tofu": ["tahu goreng"],
    "steamed tofu": ["tahu putih kukus"],
    "tofu": ["tahu putih kukus"],
    "tempeh": ["tempe kedelai goreng"],
    "fried noodles": ["mie goreng"],
    "mie goreng": ["mie goreng"],
    "spinach": ["bayam rebus"],
    "water spinach": ["tumis kangkung"],
    "broccoli": ["brokoli kukus"],
    "banana": ["pisang ambon"],
    "orange": ["jeruk manis"],
    "apple": ["apel malang"],
    "watermelon": ["semangka merah"],
    "papaya": ["pepaya potong"],
    "avocado": ["alpukat segar"],
    "meatball": ["bakso daging sapi"],
    "rendang": ["rendang daging sapi"],
    "soy milk": ["susu kedelai tawar"],
}


def _tokenize(text: str) -> set[str]:
    return {tok for tok in re.findall(r"[a-z0-9]+", text.lower()) if len(tok) >= 2}


def _score_candidate(target: str, target_tokens: set[str], cand: str, exact_weight: float) -> float:
    if cand == target:
        return exact_weight
    cand_tokens = _tokenize(cand)
    overlap = len(target_tokens & cand_tokens)
    union = max(1, len(target_tokens | cand_tokens))
    jaccard = overlap / union
    if cand.startswith(target) or target.startswith(cand):
        score = max(0.82, 0.78 + 0.16 * jaccard)
    elif overlap > 0 and (target in cand or cand in target):
        score = 0.72 + 0.2 * jaccard
    else:
        ratio = SequenceMatcher(None, target, cand).ratio()
        score = max(ratio, 0.75 * jaccard if overlap > 0 else 0.0)
    return min(0.94, score)


def match_food_name_to_tkpi(
    db: Session, detected_name: str, top_k: int = 3
) -> list[dict]:
    """Match a vision-detected food name against TKPI foods and aliases.

    Mengembalikan kandidat terurut (termasuk skor < AUTO_MATCH_MIN_SCORE)
    tanpa memaksa pencocokan. Pemanggil wajib hanya meng-auto-match item
    pertama bila skornya >= AUTO_MATCH_MIN_SCORE.
    """
    repo = FoodCatalogRepository(db)
    target = detected_name.strip().lower()
    if not target:
        return []

    target_tokens = _tokenize(target)
    extra_queries = [target]
    matched_keys: list[str] = []
    for key, expansions in sorted(
        _SYNONYM_EXPANSIONS.items(), key=lambda kv: len(kv[0]), reverse=True
    ):
        if key in target and not any(key in longer for longer in matched_keys):
            matched_keys.append(key)
            extra_queries.extend(expansions)

    foods = repo.get_all_foods()
    scored: list[tuple[float, dict]] = []

    for food in foods:
        weighted_candidates: list[tuple[str, float]] = [(food.name_id.lower(), 1.0)]
        if food.name_en:
            weighted_candidates.append((food.name_en.lower(), 0.98))
        for alias in repo.get_aliases(food.id):
            weighted_candidates.append((alias.alias_name.lower(), 0.95))

        best = 0.0
        for query in extra_queries:
            query_tokens = _tokenize(query)
            for cand, exact_weight in weighted_candidates:
                best = max(best, _score_candidate(query, query_tokens, cand, exact_weight))

        name_tokens = _tokenize(food.name_id)
        name_overlap = len(target_tokens & name_tokens) / max(1, len(target_tokens | name_tokens))
        final_score = min(1.0, best + (0.02 * name_overlap if best < 1.0 else 0.0))

        if final_score >= CANDIDATE_MIN_SCORE:
            scored.append(
                (
                    final_score,
                    {
                        "food_id": str(food.id),
                        "tkpi_code": food.tkpi_code,
                        "name_id": food.name_id,
                        "match_score": round(final_score, 3),
                    },
                )
            )

    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [entry for _, entry in scored[:top_k]]


def best_auto_match(candidates: list[dict]) -> dict | None:
    """Kembalikan kandidat terkuat HANYA bila skornya cukup kuat untuk auto-match."""
    if not candidates:
        return None
    top = candidates[0]
    try:
        score = float(top.get("match_score", 0.0))
    except (TypeError, ValueError):
        return None
    return top if score >= AUTO_MATCH_MIN_SCORE else None
