from __future__ import annotations

import uuid
from collections import defaultdict

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.exceptions import BadRequestError, NotFoundError
from app.database.base import utcnow
from app.modules.food_catalog.models import Food
from app.modules.food_catalog.repository import FoodCatalogRepository
from app.modules.meal_planner.models import (
    MealPlan,
    PlannedMeal,
    PlannedMealItem,
    ShoppingList,
    ShoppingListItem,
)
from app.modules.meal_planner.schemas import (
    MealPlanCreateRequest,
    MealPlanResponse,
    PlannedItemCreateRequest,
    PlannedMealItemOut,
    PlannedMealOut,
    PlannedSlotSyncRequest,
    ShoppingItemAddRequest,
    ShoppingItemUpdateRequest,
    ShoppingListCreateRequest,
    ShoppingListItemOut,
    ShoppingListResponse,
)


class MealPlannerService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.catalog = FoodCatalogRepository(db)

    def _build_plan_response(self, plan: MealPlan) -> MealPlanResponse:
        planned_meals = list(
            self.db.scalars(
                select(PlannedMeal)
                .where(PlannedMeal.meal_plan_id == plan.id, PlannedMeal.user_id == plan.user_id)
                .order_by(PlannedMeal.plan_date.asc(), PlannedMeal.created_at.asc())
            ).all()
        )
        pm_ids = [pm.id for pm in planned_meals]
        all_items = (
            list(
                self.db.scalars(
                    select(PlannedMealItem)
                    .where(PlannedMealItem.planned_meal_id.in_(pm_ids))
                    .order_by(PlannedMealItem.created_at.asc())
                ).all()
            )
            if pm_ids
            else []
        )
        food_ids = {it.food_id for it in all_items}
        foods_by_id = (
            {
                f.id: f
                for f in self.db.scalars(select(Food).where(Food.id.in_(food_ids))).all()
            }
            if food_ids
            else {}
        )
        items_by_pm: dict[uuid.UUID, list[PlannedMealItem]] = defaultdict(list)
        for it in all_items:
            items_by_pm[it.planned_meal_id].append(it)

        pm_outs: list[PlannedMealOut] = []
        total_cost = 0.0
        for pm in planned_meals:
            item_outs: list[PlannedMealItemOut] = []
            pm_cost = 0.0
            for item in items_by_pm.get(pm.id, []):
                food = foods_by_id.get(item.food_id)
                if item.estimated_cost_idr:
                    pm_cost += item.estimated_cost_idr
                item_outs.append(
                    PlannedMealItemOut(
                        id=item.id,
                        food_id=item.food_id,
                        food_name_id=food.name_id if food else "Unknown",
                        portion_grams=item.portion_grams,
                        estimated_cost_idr=item.estimated_cost_idr,
                    )
                )
            total_cost += pm_cost
            pm_outs.append(
                PlannedMealOut(
                    id=pm.id,
                    plan_date=pm.plan_date,
                    meal_type=pm.meal_type,
                    estimated_cost_idr=round(pm_cost, 0),
                    items=item_outs,
                )
            )
        return MealPlanResponse(
            id=plan.id,
            title=plan.title,
            start_date=plan.start_date,
            end_date=plan.end_date,
            target_daily_budget=plan.target_daily_budget,
            currency=plan.currency,
            status=plan.status,
            planned_meals=pm_outs,
            total_estimated_cost_idr=round(total_cost, 0),
            counts_toward_consumed_intake=False,
            created_at=plan.created_at,
        )

    def create_plan(self, user_id: uuid.UUID, payload: MealPlanCreateRequest) -> MealPlanResponse:
        plan = MealPlan(
            user_id=user_id,
            title=payload.title,
            start_date=payload.start_date,
            end_date=payload.end_date,
            target_daily_budget=payload.target_daily_budget,
            currency=payload.currency,
        )
        self.db.add(plan)
        self.db.commit()
        return self._build_plan_response(plan)

    def list_plans(self, user_id: uuid.UUID, limit: int = 20, offset: int = 0) -> list[MealPlanResponse]:
        plans = list(
            self.db.scalars(
                select(MealPlan)
                .where(MealPlan.user_id == user_id)
                .order_by(
                    MealPlan.start_date.desc(),
                    MealPlan.updated_at.desc(),
                    MealPlan.created_at.desc(),
                )
                .limit(limit)
                .offset(offset)
            ).all()
        )
        return [self._build_plan_response(p) for p in plans]

    def add_planned_item(
        self, user_id: uuid.UUID, plan_id: uuid.UUID, payload: PlannedItemCreateRequest
    ) -> MealPlanResponse:
        plan = self.db.scalar(select(MealPlan).where(MealPlan.id == plan_id, MealPlan.user_id == user_id))
        if plan is None:
            raise NotFoundError("Meal plan not found.")
        if payload.plan_date < plan.start_date or payload.plan_date > plan.end_date:
            raise BadRequestError("plan_date must fall within the meal plan date range.")

        food = self.catalog.get_food_by_id(payload.food_id)
        if food is None:
            raise NotFoundError("Food not found in catalog.")

        pm = self.db.scalar(
            select(PlannedMeal).where(
                PlannedMeal.meal_plan_id == plan.id,
                PlannedMeal.user_id == user_id,
                PlannedMeal.plan_date == payload.plan_date,
                PlannedMeal.meal_type == payload.meal_type,
            )
        )
        if pm is None:
            pm = PlannedMeal(
                meal_plan_id=plan.id,
                user_id=user_id,
                plan_date=payload.plan_date,
                meal_type=payload.meal_type,
                notes=payload.notes,
            )
            self.db.add(pm)
            self.db.flush()

        est_cost = (
            round((payload.portion_grams / 100.0) * food.estimated_price_idr_per_100g, 0)
            if food.estimated_price_idr_per_100g is not None
            else None
        )
        self.db.add(
            PlannedMealItem(
                planned_meal_id=pm.id,
                food_id=food.id,
                portion_grams=payload.portion_grams,
                estimated_cost_idr=est_cost,
            )
        )
        self.db.commit()
        return self._build_plan_response(plan)

    def sync_daily_slot(
        self, user_id: uuid.UUID, payload: PlannedSlotSyncRequest
    ) -> MealPlanResponse:
        now = utcnow()
        plan = self.db.scalar(
            select(MealPlan)
            .where(
                MealPlan.user_id == user_id,
                MealPlan.start_date == payload.plan_date,
                MealPlan.end_date == payload.plan_date,
            )
            .order_by(MealPlan.updated_at.desc(), MealPlan.created_at.desc())
            .limit(1)
        )
        if plan is None:
            plan = MealPlan(
                user_id=user_id,
                title=payload.title or f"Rencana Menu {payload.plan_date.isoformat()}",
                start_date=payload.plan_date,
                end_date=payload.plan_date,
                target_daily_budget=payload.daily_budget,
                currency="IDR",
            )
            self.db.add(plan)
            self.db.flush()
        else:
            if payload.daily_budget is not None:
                plan.target_daily_budget = payload.daily_budget
            plan.updated_at = now

        pm = self.db.scalar(
            select(PlannedMeal)
            .where(
                PlannedMeal.meal_plan_id == plan.id,
                PlannedMeal.user_id == user_id,
                PlannedMeal.plan_date == payload.plan_date,
                PlannedMeal.meal_type == payload.meal_type,
            )
            .limit(1)
        )

        # Deduplicate incoming items by food_id preserving order
        deduped_map: dict[uuid.UUID, float] = {}
        for item in payload.items:
            deduped_map[item.food_id] = item.portion_grams

        if payload.mode == "remove":
            if pm is not None and deduped_map:
                self.db.execute(
                    delete(PlannedMealItem).where(
                        PlannedMealItem.planned_meal_id == pm.id,
                        PlannedMealItem.food_id.in_(list(deduped_map.keys())),
                    )
                )
                remaining = self.db.scalar(
                    select(PlannedMealItem.id)
                    .where(PlannedMealItem.planned_meal_id == pm.id)
                    .limit(1)
                )
                if remaining is None:
                    self.db.delete(pm)
            self.db.commit()
            return self._build_plan_response(plan)

        foods_by_id: dict[uuid.UUID, Food] = {}
        if deduped_map:
            foods_by_id = {
                f.id: f
                for f in self.db.scalars(
                    select(Food).where(Food.id.in_(list(deduped_map.keys())))
                ).all()
            }
            missing = [fid for fid in deduped_map if fid not in foods_by_id]
            if missing:
                raise NotFoundError("Food not found in catalog.")

        if payload.mode == "replace":
            if not deduped_map:
                if pm is not None:
                    self.db.execute(
                        delete(PlannedMealItem).where(PlannedMealItem.planned_meal_id == pm.id)
                    )
                    self.db.delete(pm)
                self.db.commit()
                return self._build_plan_response(plan)
            if pm is None:
                pm = PlannedMeal(
                    meal_plan_id=plan.id,
                    user_id=user_id,
                    plan_date=payload.plan_date,
                    meal_type=payload.meal_type,
                )
                self.db.add(pm)
                self.db.flush()
            else:
                self.db.execute(
                    delete(PlannedMealItem).where(PlannedMealItem.planned_meal_id == pm.id)
                )
            for food_id, grams in deduped_map.items():
                food = foods_by_id[food_id]
                est_cost = (
                    round((grams / 100.0) * food.estimated_price_idr_per_100g, 0)
                    if food.estimated_price_idr_per_100g is not None
                    else None
                )
                self.db.add(
                    PlannedMealItem(
                        planned_meal_id=pm.id,
                        food_id=food.id,
                        portion_grams=grams,
                        estimated_cost_idr=est_cost,
                    )
                )
        else:
            # append (upsert per food_id without duplicating)
            if deduped_map:
                if pm is None:
                    pm = PlannedMeal(
                        meal_plan_id=plan.id,
                        user_id=user_id,
                        plan_date=payload.plan_date,
                        meal_type=payload.meal_type,
                    )
                    self.db.add(pm)
                    self.db.flush()
                existing_rows = {
                    row.food_id: row
                    for row in self.db.scalars(
                        select(PlannedMealItem).where(PlannedMealItem.planned_meal_id == pm.id)
                    ).all()
                }
                for food_id, grams in deduped_map.items():
                    food = foods_by_id[food_id]
                    est_cost = (
                        round((grams / 100.0) * food.estimated_price_idr_per_100g, 0)
                        if food.estimated_price_idr_per_100g is not None
                        else None
                    )
                    if food_id in existing_rows:
                        existing_rows[food_id].portion_grams = grams
                        existing_rows[food_id].estimated_cost_idr = est_cost
                        existing_rows[food_id].updated_at = now
                    else:
                        self.db.add(
                            PlannedMealItem(
                                planned_meal_id=pm.id,
                                food_id=food.id,
                                portion_grams=grams,
                                estimated_cost_idr=est_cost,
                            )
                        )

        self.db.commit()
        return self._build_plan_response(plan)

    def create_shopping_list(self, user_id: uuid.UUID, payload: ShoppingListCreateRequest) -> ShoppingListResponse:
        aggregated: dict[uuid.UUID, float] = defaultdict(float)

        if payload.meal_plan_id is not None:
            plan = self.db.scalar(
                select(MealPlan).where(MealPlan.id == payload.meal_plan_id, MealPlan.user_id == user_id)
            )
            if plan is None:
                raise NotFoundError("Meal plan not found.")
            pms = list(self.db.scalars(select(PlannedMeal).where(PlannedMeal.meal_plan_id == plan.id)).all())
            for pm in pms:
                items = list(
                    self.db.scalars(select(PlannedMealItem).where(PlannedMealItem.planned_meal_id == pm.id)).all()
                )
                for item in items:
                    aggregated[item.food_id] += item.portion_grams

        slist = ShoppingList(
            user_id=user_id,
            meal_plan_id=payload.meal_plan_id,
            title=payload.title,
        )
        self.db.add(slist)
        self.db.flush()

        item_outs: list[ShoppingListItemOut] = []
        total_cost = 0.0
        for food_id, grams in aggregated.items():
            food = self.catalog.get_food_by_id(food_id)
            if food is None:
                continue
            cost = (
                round((grams / 100.0) * food.estimated_price_idr_per_100g, 0)
                if food.estimated_price_idr_per_100g is not None
                else None
            )
            if cost:
                total_cost += cost
            row = ShoppingListItem(
                shopping_list_id=slist.id,
                food_id=food.id,
                item_name=food.name_id,
                quantity_grams=round(grams, 1),
                estimated_cost_idr=cost,
            )
            self.db.add(row)
            self.db.flush()
            item_outs.append(ShoppingListItemOut.model_validate(row))

        self.db.commit()
        return ShoppingListResponse(
            id=slist.id,
            title=slist.title,
            meal_plan_id=slist.meal_plan_id,
            status=slist.status,
            items=item_outs,
            total_estimated_cost_idr=round(total_cost, 0),
        )

    def _build_shopping_list_response(self, slist: ShoppingList) -> ShoppingListResponse:
        rows = list(
            self.db.scalars(
                select(ShoppingListItem)
                .where(ShoppingListItem.shopping_list_id == slist.id)
                .order_by(ShoppingListItem.created_at.asc())
            ).all()
        )
        items = [ShoppingListItemOut.model_validate(r) for r in rows]
        total_cost = sum(r.estimated_cost_idr or 0.0 for r in rows)
        return ShoppingListResponse(
            id=slist.id,
            title=slist.title,
            meal_plan_id=slist.meal_plan_id,
            status=slist.status,
            items=items,
            total_estimated_cost_idr=round(total_cost, 0),
        )

    def list_shopping_lists(self, user_id: uuid.UUID) -> list[ShoppingListResponse]:
        lists = list(
            self.db.scalars(
                select(ShoppingList)
                .where(ShoppingList.user_id == user_id)
                .order_by(ShoppingList.created_at.desc())
                .limit(10)
            ).all()
        )
        return [self._build_shopping_list_response(sl) for sl in lists]

    def _get_or_create_target_list(self, user_id: uuid.UUID, list_id_or_latest: str) -> ShoppingList:
        if list_id_or_latest == "latest":
            existing = self.db.scalar(
                select(ShoppingList)
                .where(ShoppingList.user_id == user_id)
                .order_by(ShoppingList.created_at.desc())
                .limit(1)
            )
            if existing is not None:
                return existing
            created = ShoppingList(user_id=user_id, title="Daftar Belanja Otomatis")
            self.db.add(created)
            self.db.commit()
            self.db.refresh(created)
            return created

        try:
            parsed_id = uuid.UUID(list_id_or_latest)
        except ValueError as exc:
            raise BadRequestError("Invalid shopping list identifier.") from exc
        found = self.db.scalar(
            select(ShoppingList).where(ShoppingList.id == parsed_id, ShoppingList.user_id == user_id)
        )
        if found is None:
            raise NotFoundError("Shopping list not found.")
        return found

    def add_shopping_item(
        self,
        user_id: uuid.UUID,
        list_id_or_latest: str,
        payload: ShoppingItemAddRequest,
    ) -> ShoppingListResponse:
        slist = self._get_or_create_target_list(user_id, list_id_or_latest)
        est_cost = payload.estimated_cost_idr
        if est_cost is None and payload.food_id is not None:
            food = self.catalog.get_food_by_id(payload.food_id)
            if food and food.estimated_price_idr_per_100g is not None:
                est_cost = round((payload.quantity_grams / 100.0) * food.estimated_price_idr_per_100g, 0)
        row = ShoppingListItem(
            shopping_list_id=slist.id,
            food_id=payload.food_id,
            item_name=payload.item_name.strip(),
            quantity_grams=payload.quantity_grams,
            estimated_cost_idr=est_cost if est_cost is not None else 5000.0,
            is_purchased=False,
        )
        self.db.add(row)
        self.db.commit()
        return self._build_shopping_list_response(slist)

    def update_shopping_item(
        self,
        user_id: uuid.UUID,
        list_id: uuid.UUID,
        item_id: uuid.UUID,
        payload: ShoppingItemUpdateRequest,
    ) -> ShoppingListResponse:
        slist = self.db.scalar(select(ShoppingList).where(ShoppingList.id == list_id, ShoppingList.user_id == user_id))
        if slist is None:
            raise NotFoundError("Shopping list not found.")
        row = self.db.scalar(
            select(ShoppingListItem).where(
                ShoppingListItem.id == item_id,
                ShoppingListItem.shopping_list_id == slist.id,
            )
        )
        if row is None:
            raise NotFoundError("Shopping list item not found.")

        if payload.is_purchased is not None:
            row.is_purchased = payload.is_purchased
        if payload.quantity_grams is not None:
            row.quantity_grams = payload.quantity_grams
        if payload.estimated_cost_idr is not None:
            row.estimated_cost_idr = payload.estimated_cost_idr
        self.db.commit()
        return self._build_shopping_list_response(slist)

    def delete_shopping_item(
        self,
        user_id: uuid.UUID,
        list_id: uuid.UUID,
        item_id: uuid.UUID,
    ) -> ShoppingListResponse:
        slist = self.db.scalar(select(ShoppingList).where(ShoppingList.id == list_id, ShoppingList.user_id == user_id))
        if slist is None:
            raise NotFoundError("Shopping list not found.")
        row = self.db.scalar(
            select(ShoppingListItem).where(
                ShoppingListItem.id == item_id,
                ShoppingListItem.shopping_list_id == slist.id,
            )
        )
        if row is None:
            raise NotFoundError("Shopping list item not found.")
        self.db.delete(row)
        self.db.commit()
        return self._build_shopping_list_response(slist)
