"""Insert development catalogue data and optionally bootstrap an admin user."""

import asyncio
import sys
from datetime import datetime, timezone
from pathlib import Path

from pymongo import AsyncMongoClient

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.core.config import settings  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.mongo import create_indexes  # noqa: E402

CATEGORIES = [
    {"name": "Brakes", "slug": "brakes", "description": "Brake pads, discs and braking components.", "image": "/images/category-brakes.webp"},
    {"name": "Engine", "slug": "engine", "description": "Engine service and performance parts.", "image": "/images/category-engine.webp"},
    {"name": "Suspension", "slug": "suspension", "description": "Suspension and steering components.", "image": "/images/category-suspension.webp"},
    {"name": "Lighting", "slug": "lighting", "description": "Headlights, lamps and lighting components.", "image": "/images/category-lighting.webp"},
    {"name": "Wheels", "slug": "wheels", "description": "Wheels and wheel accessories.", "image": "/images/category-wheels.webp"},
    {"name": "Batteries", "slug": "batteries", "description": "Automotive batteries and electrical parts.", "image": "/images/category-batteries.webp"},
]

VEHICLES = [
    {"make": "Toyota", "model": "Aqua", "year": 2015, "engine": "1.5L Hybrid", "chassis_code": "NHP10"},
    {"make": "Toyota", "model": "Corolla", "year": 2018, "engine": "1.5L", "chassis_code": "NRE210"},
    {"make": "Honda", "model": "Fit", "year": 2016, "engine": "1.3L", "chassis_code": "GK3"},
    {"make": "Suzuki", "model": "Swift", "year": 2019, "engine": "1.2L", "chassis_code": "ZC83S"},
]

PRODUCTS = [
    {"name": "Performance Brake Disc & Pad Kit", "slug": "performance-brake-disc-pad-kit", "sku": "MX-BR-101", "part_number": "MX-BR-101", "description": "Development sample brake disc and pad kit. Verify exact fitment before sale.", "category_slug": "brakes", "brand": "Motorix", "price_lkr": 24900, "stock": 12, "images": ["/images/brakes.webp"], "fitments": [{"make": "Toyota", "model": "Aqua", "year": 2015, "engine": "1.5L Hybrid", "chassis_code": "NHP10"}], "active": True},
    {"name": "Cold Air Intake Filter Kit", "slug": "cold-air-intake-filter-kit", "sku": "MX-EN-204", "part_number": "MX-EN-204", "description": "Development sample intake filter kit.", "category_slug": "engine", "brand": "Motorix", "price_lkr": 15900, "stock": 8, "images": ["/images/intake.webp"], "fitments": [{"make": "Toyota", "model": "Corolla", "year": 2018, "engine": "1.5L", "chassis_code": "NRE210"}], "active": True},
    {"name": "5W-30 Synthetic Engine Oil (5L)", "slug": "5w30-synthetic-engine-oil-5l", "sku": "MX-EN-330", "part_number": "MX-EN-330", "description": "Development sample fully synthetic engine oil.", "category_slug": "engine", "brand": "Motorix", "price_lkr": 12900, "stock": 24, "images": ["/images/oil.webp"], "fitments": [{"make": "Toyota", "model": "Aqua", "year": 2015, "engine": "1.5L Hybrid", "chassis_code": "NHP10"}, {"make": "Honda", "model": "Fit", "year": 2016, "engine": "1.3L", "chassis_code": "GK3"}], "active": True},
    {"name": "Performance Coilover Kit", "slug": "performance-coilover-kit", "sku": "MX-SU-410", "part_number": "MX-SU-410", "description": "Development sample suspension coilover kit.", "category_slug": "suspension", "brand": "Motorix", "price_lkr": 59900, "stock": 5, "images": ["/images/suspension.webp"], "fitments": [{"make": "Suzuki", "model": "Swift", "year": 2019, "engine": "1.2L", "chassis_code": "ZC83S"}], "active": True},
    {"name": "LED Headlight Assembly", "slug": "led-headlight-assembly", "sku": "MX-LI-501", "part_number": "MX-LI-501", "description": "Development sample LED headlight assembly.", "category_slug": "lighting", "brand": "Motorix", "price_lkr": 34500, "stock": 6, "images": ["/images/lighting.webp"], "fitments": [{"make": "Toyota", "model": "Corolla", "year": 2018, "engine": "1.5L", "chassis_code": "NRE210"}], "active": True},
    {"name": "Alloy Wheel - 16 inch", "slug": "alloy-wheel-16-inch", "sku": "MX-WH-602", "part_number": "MX-WH-602", "description": "Development sample 16-inch alloy wheel.", "category_slug": "wheels", "brand": "Motorix", "price_lkr": 42500, "stock": 10, "images": ["/images/wheels.webp"], "fitments": [{"make": "Honda", "model": "Fit", "year": 2016, "engine": "1.3L", "chassis_code": "GK3"}], "active": True},
    {"name": "Maintenance-Free Battery", "slug": "maintenance-free-battery", "sku": "MX-BA-701", "part_number": "MX-BA-701", "description": "Development sample maintenance-free battery.", "category_slug": "batteries", "brand": "Motorix", "price_lkr": 28900, "stock": 7, "images": ["/images/batteries.webp"], "fitments": [{"make": "Suzuki", "model": "Swift", "year": 2019, "engine": "1.2L", "chassis_code": "ZC83S"}], "active": True},
]


async def main() -> None:
    client = AsyncMongoClient(settings.mongodb_uri, appname="MotorixSeed")
    database = client[settings.mongodb_database]
    now = datetime.now(timezone.utc)

    try:
        await client.admin.command("ping")
        await create_indexes(database)

        for category in CATEGORIES:
            await database.categories.update_one(
                {"slug": category["slug"]},
                {"$set": {**category, "active": True}, "$setOnInsert": {"created_at": now}},
                upsert=True,
            )

        for vehicle in VEHICLES:
            await database.vehicles.update_one(
                vehicle,
                {"$set": {**vehicle, "active": True}},
                upsert=True,
            )

        for product in PRODUCTS:
            mutable_fields = {key: value for key, value in product.items() if key != "stock"}
            await database.products.update_one(
                {"sku": product["sku"]},
                {
                    "$set": {**mutable_fields, "updated_at": now},
                    "$setOnInsert": {"created_at": now, "stock": product["stock"]},
                },
                upsert=True,
            )

        if settings.bootstrap_admin_email and settings.bootstrap_admin_password:
            email = settings.bootstrap_admin_email.lower()
            await database.users.update_one(
                {"email": email},
                {
                    "$setOnInsert": {
                        "full_name": "Motorix Administrator",
                        "email": email,
                        "password_hash": hash_password(settings.bootstrap_admin_password),
                        "role": "admin",
                        "is_active": True,
                        "created_at": now,
                    }
                },
                upsert=True,
            )
            print(f"Bootstrap administrator ensured: {email}")
        else:
            print("No bootstrap admin configured; set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in .env.")

        print(f"Seed complete: {len(CATEGORIES)} categories, {len(VEHICLES)} vehicle variants, {len(PRODUCTS)} sample products.")
        print("WARNING: Sample catalogue data is fictional development data; verify all fitments before real sales.")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())
