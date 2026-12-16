export interface FoodImageMeta {
  src: string;
  alt: string;
}

/**
 * Maps every TKPI 2020 food code, Indonesian/English food keyword, and food category
 * strictly to verified AI-generated food photographs in /public/images/.
 */
const TKPI_CODE_IMAGES: Record<string, string> = {
  "DEV-TKPI-001": "/images/foods/nasi-putih.jpg",
  "DEV-TKPI-002": "/images/energi-stabil.jpg",
  "DEV-TKPI-003": "/images/foods/tahu-kukus.jpg",
  "DEV-TKPI-004": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-005": "/images/foods/telur-rebus.jpg",
  "DEV-TKPI-006": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-007": "/images/foods/ikan-kembung.jpg",
  "DEV-TKPI-008": "/images/foods/jeruk-manis.jpg",
  "DEV-TKPI-009": "/images/foods/pisang-ambon.jpg",
  "DEV-TKPI-010": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-011": "/images/foods/susu-kedelai.jpg",
  "DEV-TKPI-012": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-013": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-014": "/images/foods/nasi-putih.jpg",
  "DEV-TKPI-015": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-016": "/images/hero-bowl.jpg",
  "DEV-TKPI-017": "/images/hero-bowl.jpg",
  "DEV-TKPI-018": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-019": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-020": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-021": "/images/hero-bowl.jpg",
  "DEV-TKPI-022": "/images/energi-stabil.jpg",
  "DEV-TKPI-023": "/images/foods/tahu-kukus.jpg",
  "DEV-TKPI-024": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-025": "/images/menu-stres.jpg",
  "DEV-TKPI-026": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-027": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-028": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-029": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-030": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-031": "/images/foods/ikan-kembung.jpg",
  "DEV-TKPI-032": "/images/foods/ikan-kembung.jpg",
  "DEV-TKPI-033": "/images/foods/ikan-kembung.jpg",
  "DEV-TKPI-034": "/images/foods/ikan-kembung.jpg",
  "DEV-TKPI-035": "/images/foods/telur-rebus.jpg",
  "DEV-TKPI-036": "/images/foods/telur-rebus.jpg",
  "DEV-TKPI-037": "/images/foods/susu-kedelai.jpg",
  "DEV-TKPI-038": "/images/foods/susu-kedelai.jpg",
  "DEV-TKPI-039": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-040": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-041": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-042": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-043": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-044": "/images/foods/pepaya-jambu.jpg",
  "DEV-TKPI-045": "/images/foods/pepaya-jambu.jpg",
  "DEV-TKPI-046": "/images/foods/pepaya-jambu.jpg",
  "DEV-TKPI-047": "/images/foods/pepaya-jambu.jpg",
  "DEV-TKPI-048": "/images/foods/pepaya-jambu.jpg",
  "DEV-TKPI-049": "/images/hero-bowl.jpg",
  "DEV-TKPI-050": "/images/foods/ayam-panggang.jpg",
  "DEV-TKPI-051": "/images/foods/nasi-putih.jpg",
  "DEV-TKPI-052": "/images/foods/tumis-kangkung.jpg",
  "DEV-TKPI-053": "/images/menu-stres.jpg",
  "DEV-TKPI-054": "/images/foods/susu-kedelai.jpg",
  "DEV-TKPI-055": "/images/foods/susu-kedelai.jpg",
  "DEV-TKPI-056": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-057": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-058": "/images/foods/kacang-umbi.jpg",
  "DEV-TKPI-059": "/images/hero-bowl.jpg",
  "DEV-TKPI-060": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-061": "/images/foods/bayam-rebus.jpg",
  "DEV-TKPI-062": "/images/hero-bowl.jpg",
};

const KEYWORD_IMAGES: Array<[string[], string]> = [
  [["bayam", "spinach", "selada", "sayur asem", "sayur sop"], "/images/foods/bayam-rebus.jpg"],
  [["kangkung", "brokoli", "capcay", "gado", "pecel", "sayur"], "/images/foods/tumis-kangkung.jpg"],
  [["tempe orek"], "/images/hero-bowl.jpg"],
  [["tempe", "tempeh"], "/images/energi-stabil.jpg"],
  [["tahu", "tofu"], "/images/foods/tahu-kukus.jpg"],
  [["telur", "egg", "dadar", "ceplok"], "/images/foods/telur-rebus.jpg"],
  [["bubur", "oat"], "/images/menu-stres.jpg"],
  [["nasi goreng", "mie", "bihun", "bakmi", "sambal"], "/images/hero-bowl.jpg"],
  [["ayam", "chicken", "soto", "hati", "rendang", "daging", "sapi", "bakso"], "/images/foods/ayam-panggang.jpg"],
  [["ikan", "lele", "tongkol", "kembung", "bandeng", "teri", "fish"], "/images/foods/ikan-kembung.jpg"],
  [["jeruk", "orange", "citrus"], "/images/foods/jeruk-manis.jpg"],
  [["pisang", "banana"], "/images/foods/pisang-ambon.jpg"],
  [["pepaya", "jambu", "semangka", "apel", "alpukat", "buah", "melon"], "/images/foods/pepaya-jambu.jpg"],
  [["susu", "yogurt", "kelapa", "milk", "kedelai"], "/images/foods/susu-kedelai.jpg"],
  [["kacang", "edamame", "ubi", "kentang", "jagung", "roti", "kerupuk"], "/images/foods/kacang-umbi.jpg"],
  [["nasi", "rice"], "/images/foods/nasi-putih.jpg"],
];

const CATEGORY_IMAGES: Record<string, string> = {
  cereals: "/images/foods/nasi-putih.jpg",
  legumes: "/images/energi-stabil.jpg",
  meat_poultry: "/images/foods/ayam-panggang.jpg",
  fish_seafood: "/images/foods/ikan-kembung.jpg",
  eggs_dairy: "/images/foods/telur-rebus.jpg",
  vegetables: "/images/foods/bayam-rebus.jpg",
  fruits: "/images/foods/pepaya-jambu.jpg",
  mixed_dishes: "/images/hero-bowl.jpg",
  beverages_snacks: "/images/foods/susu-kedelai.jpg",
};

export function getFoodPhoto(opts: {
  tkpiCode?: string | null;
  nameId?: string | null;
  categoryCode?: string | null;
}): FoodImageMeta {
  const name = (opts.nameId || "").trim();
  const lower = name.toLowerCase();

  if (opts.tkpiCode && TKPI_CODE_IMAGES[opts.tkpiCode]) {
    return {
      src: TKPI_CODE_IMAGES[opts.tkpiCode],
      alt: name || opts.tkpiCode,
    };
  }

  for (const [keywords, path] of KEYWORD_IMAGES) {
    if (keywords.some((kw) => lower.includes(kw))) {
      return { src: path, alt: name || "Makanan lokal TKPI" };
    }
  }

  if (opts.categoryCode && CATEGORY_IMAGES[opts.categoryCode]) {
    return {
      src: CATEGORY_IMAGES[opts.categoryCode],
      alt: name || "Makanan lokal TKPI",
    };
  }

  return {
    src: "/images/hero-bowl.jpg",
    alt: name || "Menu seimbang NutriBalance",
  };
}

export function getComboPhoto(
  title: string,
  foods: Array<{ tkpi_code?: string | null; name_id?: string | null }>
): FoodImageMeta {
  const lower = title.toLowerCase();
  if (lower.includes("besi") || lower.includes("bayam") || lower.includes("tempe")) {
    return { src: "/images/energi-stabil.jpg", alt: title };
  }
  if (lower.includes("kalsium") || lower.includes("tahu") || lower.includes("susu")) {
    return { src: "/images/foods/tahu-kukus.jpg", alt: title };
  }
  if (lower.includes("stres") || lower.includes("tenang")) {
    return { src: "/images/menu-stres.jpg", alt: title };
  }
  if (foods.length > 0) {
    return getFoodPhoto({ tkpiCode: foods[0].tkpi_code, nameId: foods[0].name_id });
  }
  return { src: "/images/hero-bowl.jpg", alt: title };
}
