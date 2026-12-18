"""Tests for the database seeding utility (app.db.seed)."""

from app.db.seed import seed_all, seed_items_catalog
from app.models import Household, InventoryEntry, Item, ItemType


def test_seed_items_catalog_can_be_created_and_read(db_session):
    """Running seed_items_catalog populates catalog items that can be read back."""
    seeded_count = seed_items_catalog(db_session)

    saved_item = db_session.get(Item, 71001)
    assert seeded_count > 0
    assert saved_item is not None
    assert saved_item.name == "Minced Beef"


def test_seed_items_catalog_is_idempotent(db_session):
    """Running seed_items_catalog twice safely updates without duplicating rows."""
    first_count = seed_items_catalog(db_session)
    second_count = seed_items_catalog(db_session)

    assert first_count == second_count


def test_seed_items_catalog_prunes_removed_items_safely(db_session):
    """Removed seeded items (and their stale inventory refs) are pruned; custom items (>=99001) are preserved."""
    # Pre-insert a stale unused seeded item, a stale in-use seeded item, and a custom item.
    stale_unused = Item(
        id=11005,
        name="Kaffir Lime",
        item_type=ItemType.INGREDIENT,
        category="FRUIT",
        subcategory="CITRUS",
        default_unit="piece",
    )
    stale_in_use = Item(
        id=13009,
        name="Longan",
        item_type=ItemType.INGREDIENT,
        category="FRUIT",
        subcategory="TROPICAL",
        default_unit="g",
    )
    custom_item = Item(
        id=99001,
        name="Custom Homemade Sauce",
        item_type=ItemType.INGREDIENT,
        category="SPICE_SAUCE",
        subcategory="OIL_SAUCE",
        default_unit="ml",
    )
    household = Household(name="Seed Prune Test Home")
    db_session.add_all([stale_unused, stale_in_use, custom_item, household])
    db_session.flush()
    stale_entry = InventoryEntry(
        household_id=household.id,
        item_id=stale_in_use.id,
        is_available=True,
        quantity=100,
        unit="g",
    )
    db_session.add(stale_entry)
    db_session.commit()
    stale_entry_id = stale_entry.id

    seed_items_catalog(db_session)

    assert db_session.get(Item, 11005) is None
    assert db_session.get(Item, 13009) is None
    assert db_session.get(InventoryEntry, stale_entry_id) is None
    assert db_session.get(Item, 99001) is not None
    assert db_session.get(Item, 12001).name == "Red Apple"
    assert db_session.get(Item, 12016).name == "Green Apple"
    assert db_session.get(Item, 12017).name == "Yellow Apple"
    assert db_session.get(Item, 31002).name == "Red Lentils"
    assert db_session.get(Item, 31039).name == "Green Lentils"


def test_seed_all_runs_without_errors(db_session):
    """seed_all master runner completes cleanly and populates items."""
    seed_all(session=db_session)

    saved_item = db_session.get(Item, 11001)
    assert saved_item is not None
    assert saved_item.name == "Lemon"
