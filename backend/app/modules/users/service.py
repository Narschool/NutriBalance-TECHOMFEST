from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.modules.users.models import User
from app.modules.users.repository import UserRepository


class UserService:
    def __init__(self, db: Session) -> None:
        self.repo = UserRepository(db)

    def get_active_user(self, user_id: uuid.UUID) -> User:
        user = self.repo.get_by_id(user_id)
        if user is None or user.status in {"suspended", "deleted"}:
            raise NotFoundError("User account not found.")
        return user
