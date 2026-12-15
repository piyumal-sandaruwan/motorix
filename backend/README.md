# Motorix Backend – Phase 3

FastAPI + MongoDB backend for the Motorix vehicle spare-parts e-commerce application.

This backend is designed to serve two clients:

1. The React storefront and admin dashboard.
2. A future, separate LangGraph/Ollama AI service through authorized HTTP APIs.

The AI service must not connect directly to MongoDB. It should call the same APIs and business services used by the storefront, with customer-scoped authorization.

## Requirements

Overview is the default admin dashboard section. Admin-only
`GET /api/v1/admin/overview` returns total orders, pending orders, product count
and low-stock alerts. Totals cover all records, including inactive products in
the product count. Alerts include active products with stock at or below the
threshold (default 5), including zero stock, sorted by stock then name.
The alert list supports `page` and `page_size` (default 10, maximum 100);
`threshold` accepts 0–1000. Alert pagination does not limit the totals.
The overview links to pending orders and product stock management and supports
manual refresh. It does not calculate revenue or payment status.

The Motorix admin dashboard includes an Orders tab with item totals, delivery
details, search and status filters. Admin-only `GET /api/v1/orders/admin/all`
accepts `page`, `page_size` (up to 100), `q` and `status`. The dashboard
requests 25 records per page. Search matches order references, recipient names,
phone numbers, cities, product names and SKUs.
`PATCH /api/v1/orders/admin/{order_id}/status` advances orders through
pending → processing → shipped → delivered. Invalid transitions and concurrent
updates return HTTP 409. Status changes do not collect payment or deduct stock again.

Product and category uploads use Supabase Storage through the authenticated
`POST /api/v1/admin/images` endpoint. Product images use `SUPABASE_PRODUCT_BUCKET`;
category images use `SUPABASE_ASSET_BUCKET` via `?kind=asset`.
Keep `SUPABASE_URL`, `SUPABASE_SECRET_KEY` and the two bucket names in
`backend/.env`. Both image buckets must allow public downloads.
Secrets belong only on the backend. The upload limit remains 5 MB, and
JPEG/PNG/WebP uploads are resized to at most 1600 pixels and encoded as WebP.

To migrate existing MongoDB and local images, run from the backend folder

```powershell
.\.venv\Scripts\python.exe -m scripts.migrate_images
```

The script verifies each public download before changing product/category
references and generates frontend asset URL mappings. It retains original files
and MongoDB image records. Content hashes allow safe repeated uploads. Rebuild
the frontend after migration. The legacy `/catalog-images/{digest}` route remains
available for old links. Catalogue records remain in MongoDB.

The storefront checkout is available at `/checkout` after customer login.
It reviews the device cart through authenticated `POST /api/v1/orders/quote`
with `{"items":[{"product_id":"...","quantity":1}]}`.
The server returns current item prices, stock validation, subtotal, delivery and total.
Delivery uses the existing LKR 500 flat fee.

`POST /api/v1/orders/checkout` accepts `shipping_address`, `cart` containing the
same items, `expected_total_lkr` and a UUID `request_id`. Retries must reuse the
same request ID and payload. Orders are created with pending status and no payment
is collected. Price changes or insufficient stock return HTTP 409 for review.
The original server-cart checkout request remains supported.

Restart the backend after updating so its startup creates the unique checkout
request index. MongoDB must support transactions through a replica set or Atlas.
Tests use mocked database operations and do not place real customer orders.

- Python 3.11 or newer
- MongoDB 7.0+ (local replica set) or MongoDB Atlas
- PowerShell on Windows, or a terminal on macOS/Linux

## 1. Create a virtual environment

From the `backend` directory:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
```

If PowerShell blocks activation, use:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

## 2. Install dependencies

```powershell
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

## 3. Configure environment

```powershell
Copy-Item .env.example .env
```

Generate a strong JWT secret:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Paste the generated value into `JWT_SECRET_KEY` in `.env`.

Configure `MONGODB_URI` and `MONGODB_DATABASE` in `.env`.

### MongoDB transaction requirement

Checkout decrements product stock and creates an order in a single MongoDB transaction. MongoDB transactions require a replica set or a sharded cluster; a standalone local MongoDB server is not sufficient.

For a local Windows MongoDB Community installation:

1. Find the `mongod.cfg` file used by your MongoDB Windows service.
2. Add this configuration (preserve any existing YAML settings):

```yaml
replication:
  replSetName: rs0
```

3. Restart the MongoDB service from an elevated PowerShell window:

```powershell
Restart-Service MongoDB
```

4. Open `mongosh` and initialize the single-node replica set once:

```javascript
rs.initiate({
  _id: "rs0",
  members: [{ _id: 0, host: "localhost:27017" }]
})
```

5. Check that `rs.status()` reports a primary member.

Then use:

```env
MONGODB_URI=mongodb://localhost:27017/?replicaSet=rs0
MONGODB_DATABASE=motorix
```

Alternatively, use a MongoDB Atlas replica-set connection string. Never commit the Atlas URI or database credentials to GitHub.

## 4. Seed development data

Optionally configure an administrator in `.env`:

```env
BOOTSTRAP_ADMIN_EMAIL=admin@example.com
BOOTSTRAP_ADMIN_PASSWORD=use-a-long-unique-password-here
```

Then run:

```powershell
python scripts/seed_data.py
```

The seed script creates six categories, four vehicle variants and seven sample products. It optionally creates the initial administrator account. The sample parts and fitments are fictional development data; do not use them to make real vehicle safety or compatibility claims.

## 5. Run the API

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Open:

- API docs: http://127.0.0.1:8000/docs
- OpenAPI JSON: http://127.0.0.1:8000/openapi.json
- Liveness: http://127.0.0.1:8000/api/v1/health/live
- Readiness: http://127.0.0.1:8000/api/v1/health/ready

The React Vite app runs on `http://localhost:5173`, which is included in the default CORS allowlist.

## API overview

All routes are prefixed with `/api/v1`.

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/health/live` | Public | Process liveness |
| GET | `/health/ready` | Public | MongoDB readiness |
| POST | `/auth/register` | Public | Register customer |
| POST | `/auth/login` | Public | Login and receive JWT |
| GET | `/auth/me` | Customer/Admin | Current user |
| GET | `/categories` | Public | Active categories |
| POST | `/admin/categories` | Admin | Create category |
| GET | `/vehicles` | Public | Vehicle variants |
| POST | `/admin/vehicles` | Admin | Add vehicle variant |
| GET | `/products` | Public | Search/filter/paginate products |
| GET | `/products/{product_id}` | Public | Product detail |
| POST | `/admin/products` | Admin | Create product |
| PATCH | `/admin/products/{product_id}` | Admin | Update product/stock/fitment |
| GET | `/cart` | Customer | Read own cart |
| POST | `/cart/items` | Customer | Add product to own cart |
| PUT | `/cart/items/{product_id}` | Customer | Set cart item quantity |
| DELETE | `/cart/items/{product_id}` | Customer | Remove cart item |
| POST | `/orders/checkout` | Customer | Create order from own cart |
| GET | `/orders/mine` | Customer | List own orders |
| GET | `/orders/{order_id}` | Customer | Read own order only |
| GET | `/orders/admin/all` | Admin | List orders |
| PATCH | `/orders/admin/{order_id}/status` | Admin | Update order status |
| POST | `/support/tickets` | Customer | Create support ticket |
| GET | `/support/tickets/mine` | Customer | List own tickets |
| GET | `/support/admin/tickets` | Admin | List support tickets |
| PATCH | `/support/admin/tickets/{ticket_id}/status` | Admin | Update ticket status |

### Product search examples

```text
GET /api/v1/products?q=brake
GET /api/v1/products?category=brakes
GET /api/v1/products?make=Toyota&model=Aqua&year=2015
GET /api/v1/products?make=Toyota&model=Aqua&year=2015&engine=1.5L%20Hybrid&chassis_code=NHP10
GET /api/v1/products?make=Toyota&model=Aqua&year=2015
GET /api/v1/products?make=Toyota&model=Aqua&year=2015&engine=1.5L%20Hybrid&chassis_code=NHP10&category=brakes
```

Product fitment data in the seed file is illustrative. For real sales, verify fitment against reliable manufacturer/catalogue data, including engine and chassis variants where required.

## Authentication

- Registration always creates a `customer`; clients cannot choose their role.
- Admin accounts are created through the bootstrap seed configuration.
- Passwords are hashed with Argon2 via `pwdlib`.
- Protected routes require `Authorization: Bearer <access_token>`.
- Customer order/cart/ticket queries are scoped to the authenticated user's MongoDB ID.
- Admin routes require the `admin` role.

## Architecture and coding standards

```text
app/
├── api/v1/endpoints/   # HTTP routes only
├── core/               # settings, auth, dependencies, ID helpers
├── db/                 # MongoDB lifecycle and indexes
├── schemas/            # Pydantic request/response models
├── services/           # business rules and use cases
└── main.py             # application composition
scripts/                # seed data and bootstrap admin
 tests/                 # automated tests
```

- Async MongoDB access through PyMongo's `AsyncMongoClient`.
- Pydantic request validation and explicit response models.
- Business logic separated from route handlers.
- Customer and admin authorization enforced server-side.
- Product stock is conditionally decremented during checkout.
- MongoDB transactions keep stock changes, order creation and cart clearing atomic.
- Environment secrets are excluded from version control.

## 6. Run tests and quality checks

```powershell
pytest
ruff check .
ruff format --check .
```

## Important Phase 3 limitations

This is a development backend foundation, not yet a complete payment-enabled production store.

- No payment gateway or payment reconciliation is implemented.
- No refresh-token rotation, email verification, password reset or MFA yet.
- No production rate limiting, audit-event pipeline or centralized secret manager yet.
- No live courier integration.
- No AI endpoints are included; the future AI service should call the authorized commerce APIs.
- Order checkout currently creates a pending order and reserves/decrements stock; payment confirmation and cancellation/restock workflows must be designed before real sales.
- The sample catalogue, prices and fitments are fictional. Validate every part and fitment before selling safety-critical automotive components.

Before public deployment, add payment workflows, operational monitoring, backup/restore, rate limiting, security review, load testing and full integration tests.
