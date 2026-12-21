"""Unit tests for the low-stock rule and unit conversion used by the shopping list (FR-34).

An ingredient the household cooks with is put on the list when its stock is
missing, used up or below a per-unit threshold. These tests use in-memory
objects and need no database.
"""

import pytest

from app.models.inventory_entry import InventoryEntry
from app.models.item import Item, ItemType
from app.services.shopping_list_service import _conversion_factor, _is_low_stock


def item(default_unit="g"):
    return Item(
        id=1, name="Flour", item_type=ItemType.INGREDIENT,
        category="X", subcategory="Y", default_unit=default_unit,
    )


def stock(quantity, unit="g", is_available=True):
    return InventoryEntry(
        household_id=1, item_id=1, quantity=quantity, unit=unit, is_available=is_available
    )


# ---------- _is_low_stock ----------

def test_missing_inventory_entry_is_low_stock():
    assert _is_low_stock(None, item()) is True


def test_unavailable_entry_is_low_stock():
    assert _is_low_stock(stock(5000, is_available=False), item()) is True


def test_entry_without_a_tracked_quantity_is_not_low_stock():
    """Quantity null means "available, amount not tracked"."""
    assert _is_low_stock(stock(None, unit=None), item()) is False


@pytest.mark.parametrize("quantity", [0, -1])
def test_used_up_entry_is_low_stock(quantity):
    assert _is_low_stock(stock(quantity), item()) is True


@pytest.mark.parametrize(
    ("unit", "low", "enough"),
    [
        ("g", 299, 300),
        ("kg", 0.29, 0.3),
        ("ml", 499, 500),
        ("l", 0.49, 0.5),
        ("piece", 1, 2),
        ("pack", 1, 2),
    ],
)
def test_each_unit_has_its_own_threshold(unit, low, enough):
    assert _is_low_stock(stock(low, unit=unit), item(unit)) is True
    assert _is_low_stock(stock(enough, unit=unit), item(unit)) is False


def test_unit_names_are_matched_case_insensitively():
    assert _is_low_stock(stock(100, unit=" KG "), item("kg")) is False
    assert _is_low_stock(stock(0.1, unit="KG"), item("kg")) is True


def test_entry_without_a_unit_falls_back_to_the_item_default_unit():
    assert _is_low_stock(stock(200, unit=None), item("g")) is True
    assert _is_low_stock(stock(800, unit=None), item("g")) is False


def test_low_stock_compares_the_same_amount_in_any_unit_consistently():
    """250 g and 0.25 kg are the same amount, so they must get the same verdict."""
    assert _is_low_stock(stock(250, unit="g"), item("g")) == _is_low_stock(
        stock(0.25, unit="kg"), item("kg")
    )


def test_unknown_unit_is_not_flagged():
    assert _is_low_stock(stock(1, unit="cup"), item("cup")) is False


# ---------- _conversion_factor ----------

@pytest.mark.parametrize(
    ("src", "dst", "factor"),
    [("kg", "g", 1000.0), ("g", "kg", 0.001), ("l", "ml", 1000.0), ("ml", "l", 0.001)],
)
def test_conversion_between_metric_units(src, dst, factor):
    assert _conversion_factor(src, dst) == pytest.approx(factor)


@pytest.mark.parametrize(
    ("src", "dst"), [("g", "g"), ("KG", "kg"), (None, "g"), ("g", None), ("", "")]
)
def test_same_or_missing_units_need_no_conversion(src, dst):
    assert _conversion_factor(src, dst) == 1.0


@pytest.mark.parametrize(("src", "dst"), [("g", "ml"), ("piece", "g"), ("pack", "piece")])
def test_incompatible_units_cannot_be_converted(src, dst):
    assert _conversion_factor(src, dst) is None
