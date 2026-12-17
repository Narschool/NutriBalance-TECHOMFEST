"""Central SQLAlchemy model registry for Alembic and metadata initialization."""

from app.database.base import Base  # noqa: F401
from app.modules.akg.models import AKGTarget  # noqa: F401
from app.modules.auth.models import (  # noqa: F401
    AuditLog,
    EmailVerificationToken,
    PasswordResetToken,
    RefreshToken,
    UserConsent,
    UserSession,
)
from app.modules.budget.models import ExpenseRecord, FoodPriceEstimate  # noqa: F401
from app.modules.food_catalog.models import (  # noqa: F401
    DatasetVersion,
    Food,
    FoodAlias,
    FoodCategory,
    FoodCompositionSource,
    FoodNutrient,
    FoodUnitConversion,
    NutrientDefinition,
    ServingUnit,
)
from app.modules.food_journal.models import Meal, MealItem  # noqa: F401
from app.modules.food_recognition.models import (  # noqa: F401
    DetectedFoodItem,
    DetectedIngredient,
    FoodScan,
    RecognitionFeedback,
    ScanImage,
    ScanResult,
)
from app.modules.meal_planner.models import (  # noqa: F401
    MealPlan,
    PlannedMeal,
    PlannedMealItem,
    ShoppingList,
    ShoppingListItem,
)
from app.modules.notifications.models import (  # noqa: F401
    NotificationPreference,
    NotificationRecord,
)
from app.modules.nutrient_synergy.models import (  # noqa: F401
    NutrientInhibitorRule,
    NutrientSynergyRule,
)
from app.modules.nutrition.models import (  # noqa: F401
    DailyNutritionSummary,
    MealNutritionSnapshot,
    NutrientIntakeRecord,
)
from app.modules.profiles.models import (  # noqa: F401
    AnthropometricRecord,
    DietaryPreference,
    DietaryRestriction,
    DislikedFood,
    FoodAllergy,
    FoodIntolerance,
    LifestyleProfile,
    UserActivityRecord,
    UserBudget,
    UserProfile,
)
from app.modules.recommendations.models import (  # noqa: F401
    FoodRecommendation,
    NutrientGapSnapshot,
    RecommendationFeedback,
    RecommendationItem,
)
from app.modules.stress_support.models import (  # noqa: F401
    BreathingSession,
    MoodCheckin,
    StressSupportRecommendation,
    WellnessActivityRecord,
)
from app.modules.users.models import User  # noqa: F401
