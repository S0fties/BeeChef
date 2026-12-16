from enum import IntEnum
from sqlalchemy import CheckConstraint, Column, ForeignKey, Integer, SmallInteger, UniqueConstraint
from sqlalchemy.orm import relationship

from app.db.session import Base  # Adjust import to match your Base location


class DietType(IntEnum):
    VEGAN = 1
    MEDITERRANEAN = 2
    LOW_FAT = 3
    HIGH_CARB = 4
    KETOGENIC = 5
    PALEO = 6
    GLUTEN_FREE = 7
    DAIRY_FREE = 8
    VEGETARIAN = 9
    HIGH_PROTEIN = 10
    PESCATARIAN = 11
    FLEXITARIAN = 12
    LOW_CARB = 13
    WHOLE30 = 14
    WHOLE_FOODS = 15
    DASH = 16
    ANTI_INFLAMMATORY = 17
    FODMAP = 18


class UserDiet(Base):
    __tablename__ = "user_diets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    diet_type = Column(SmallInteger, nullable=False)

    __table_args__ = (
        CheckConstraint("diet_type >= 0 AND diet_type <= 255", name="ck_user_diets_diet_type_uint8"),
        UniqueConstraint("user_id", "diet_type", name="uq_user_diets_user_id_diet_type"),
    )

    user = relationship("User", back_populates="diets")  # Optional: add `diets = relationship("UserDiet", back_populates="user", cascade="all, delete-orphan")` on User