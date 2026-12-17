"""Recipe, FavoriteMeal and RecipeConsumption ORM models."""

import enum
from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


class RecipeStatus(str, enum.Enum):
    """Review decision on a generated recipe (FR-29 / FR-30)."""

    SUGGESTED = "suggested"
    APPROVED = "approved"
    REJECTED = "rejected"


class Recipe(Base):
    """A modular, block-based recipe stored in PostgreSQL."""

    __tablename__ = "recipes"

    meal_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        primary_key=True,
        default=uuid4,
    )

    # users.id is an integer primary key in the existing schema.
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    total_prep_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # How many people the ingredient amounts are for (chosen in the generation form).
    servings: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Stored as PostgreSQL TEXT[] and indexed with GIN for && / @> queries.
    tags: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        default=list,
        server_default=text("'{}'::text[]"),
    )

    # Stores the serialized RecipeBlock[] array directly as JSONB.
    blocks: Mapped[list[dict[str, Any]]] = mapped_column(JSONB, nullable=False)

    is_public: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    # Distinguish user-authored recipes from AI-generated suggestions.
    is_personal: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )
    is_household_shared: Mapped[bool] = mapped_column(
        Boolean,
        nullable=False,
        default=False,
        server_default=text("false"),
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

    # The generation household, or the household a personal recipe is shared with.
    household_id: Mapped[int | None] = mapped_column(
        ForeignKey("households.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    # The 3 meals suggested in one request share this id; choosing one rejects the others.
    suggestion_group_id: Mapped[UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        nullable=True,
        index=True,
    )

    # Appliances the recipe needs (names from the household's appliance list).
    required_appliances: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        default=list,
        server_default=text("'{}'::text[]"),
    )

    # Appliances the recipe needs that the household did not have when it was suggested
    # (only possible when the user chose "Ignore missing appliances").
    missing_appliances: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        default=list,
        server_default=text("'{}'::text[]"),
    )

    # Serialized RecipeIngredient[] (catalog item_id, name, quantity, unit, missing).
    ingredients: Mapped[list[dict[str, Any]]] = mapped_column(
        JSONB,
        nullable=False,
        default=list,
        server_default=text("'[]'::jsonb"),
    )

    status: Mapped[RecipeStatus] = mapped_column(
        SAEnum(
            RecipeStatus,
            name="recipe_status",
            values_callable=lambda enum_class: [member.value for member in enum_class],
        ),
        nullable=False,
        default=RecipeStatus.SUGGESTED,
        server_default=RecipeStatus.SUGGESTED.value,
    )
    decided_by_user_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    decided_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        nullable=True,
    )

    __table_args__ = (
        Index("ix_recipes_tags_gin", "tags", postgresql_using="gin"),
    )


class FavoriteMeal(Base):
    """Join table storing meals favorited by a user."""

    __tablename__ = "favorite_meals"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        primary_key=True,
    )
    meal_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("recipes.meal_id", ondelete="CASCADE"),
        primary_key=True,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class RecipeGeneration(Base):
    """One press of "Suggest recipes": who asked, for which household, and what was suggested.

    Used to keep suggestions fresh: recent suggestions are not repeated, and an approved
    recipe is not suggested again until a number of generations have passed.
    """

    __tablename__ = "recipe_generations"

    id: Mapped[int] = mapped_column(primary_key=True)
    household_id: Mapped[int | None] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"),
        index=True,
    )
    titles: Mapped[list[str]] = mapped_column(
        ARRAY(Text),
        nullable=False,
        default=list,
        server_default=text("'{}'::text[]"),
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class RecipeConsumption(Base):
    """What an approved meal took from inventory: one row per catalog item.

    The unique (meal_id, item_id) pair makes a second deduction for the same meal
    impossible (FR-32), and the rows double as the household's cooking history.
    """

    __tablename__ = "recipe_consumptions"
    __table_args__ = (
        UniqueConstraint("meal_id", "item_id", name="uq_recipe_consumptions_meal_item"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    meal_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("recipes.meal_id", ondelete="CASCADE"),
        index=True,
    )
    household_id: Mapped[int] = mapped_column(
        ForeignKey("households.id", ondelete="CASCADE"),
        index=True,
    )
    item_id: Mapped[int] = mapped_column(
        ForeignKey("items.id", ondelete="RESTRICT"),
        index=True,
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )


class RecipeImage(Base):
    """Cover photo attached to a recipe card, stored separately so list queries never load bytes."""

    __tablename__ = "recipe_images"
    __table_args__ = (
        CheckConstraint(
            "mime_type IN ('image/jpeg', 'image/png', 'image/webp')",
            name="ck_recipe_images_mime_type",
        ),
    )

    recipe_id: Mapped[UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("recipes.meal_id", ondelete="CASCADE"),
        primary_key=True,
    )
    image_data: Mapped[bytes] = mapped_column(LargeBinary, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(20), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )
