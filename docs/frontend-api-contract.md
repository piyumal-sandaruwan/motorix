# Motorix frontend ↔ backend API contract

Backend base URL during local development: `http://127.0.0.1:8000/api/v1`

## Frontend catalogue mapping

The current React prototype uses this product shape:

```ts
interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  image: string;
  stock: number;
  partNumber: string;
  fitments: { make: string; model: string; year: string }[];
}
```

The backend returns:

```json
{
  "id": "...",
  "name": "Performance Brake Disc & Pad Kit",
  "slug": "performance-brake-disc-pad-kit",
  "sku": "MX-BR-101",
  "part_number": "MX-BR-101",
  "description": "...",
  "category_slug": "brakes",
  "brand": "Motorix",
  "price_lkr": 24900,
  "stock": 12,
  "images": ["/images/brakes.webp"],
  "fitments": [
    { "make": "Toyota", "model": "Aqua", "year": 2015, "engine": "1.5L Hybrid", "chassis_code": "NHP10" }
  ],
  "active": true
}
```

Create a frontend adapter instead of changing every UI component:

```ts
export function mapApiProduct(api: ApiProduct): Product {
  return {
    id: api.id,
    name: api.name,
    category: titleCase(api.category_slug),
    price: api.price_lkr,
    image: api.images[0] ?? "/images/hero.webp",
    stock: api.stock,
    partNumber: api.part_number,
    fitments: api.fitments.map((fitment) => ({
      make: fitment.make,
      model: fitment.model,
      year: String(fitment.year),
    })),
  };
}
```

`titleCase` is a small frontend helper to convert `brakes` to `Brakes`. Keep API-specific naming in the adapter; reusable product cards should continue receiving the existing frontend `Product` type.

## Main frontend integration calls

- Homepage catalogue: `GET /products?page=1&page_size=12`
- Search: `GET /products?q=<encoded query>`
- Category: `GET /products?category=brakes`
- Vehicle fitment: `GET /products?make=Toyota&model=Aqua&year=2015`
- Category tiles: `GET /categories`
- Vehicle selector: `GET /vehicles?make=Toyota`
- Product detail: `GET /products/{id}`

Authenticated calls must include `Authorization: Bearer <access_token>`.

Do not store admin secrets or MongoDB credentials in the React app. Never let the browser call MongoDB directly.
