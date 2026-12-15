# Motorix AI · Multi-Agent Product Support

The request-local LangGraph runs Supervisor → Product Agent → Supervisor → End
for product questions, and Supervisor → End for general questions.
Gemini selects an allowlisted tool and validated arguments. The Product Agent executes
LangChain StructuredTools through the commerce HTTP API. The Supervisor passes the
structured result to the existing chat response without a second generation that could
alter prices or stock. There is a six-step recursion limit, an overall request deadline,
safe error responses and logs of node/tool names without messages or credentials.
No checkpointer, database connection or remote tracing is enabled.

Tools use existing public endpoints only.

| Tool | Commerce endpoint |
| --- | --- |
| search_products | GET /api/v1/products with validated filters |
| get_product_details | GET /api/v1/products/{product_id} |
| check_stock | GET /api/v1/products/{product_id}, authoritative stock field |

Use names, SKUs or part numbers for searches. Detail and stock tools accept a known
24-character product ID. Unknown products produce an empty product list, and
commerce failures produce HTTP 503. No new commerce endpoint is required.

This standalone FastAPI service answers one customer message per request using the
[Google GenAI Python SDK](https://googleapis.github.io/python-genai/). The React support drawer
sends the current question and up to four previous exchanges to Gemini through this service.
Closing the drawer clears the conversation. The service stores no conversations.
Gemini can request a read-only search of the public commerce `GET /products` endpoint.
The service builds product results directly from current catalogue records. It has
no direct access to orders, accounts or checkout.

For tracking, Gemini requests an `order_lookup` of `latest`, `recent`, `specific`
or `follow_up`. React uses the customer session to call `GET /orders/mine`.
The browser masks MTR references in chat requests and keeps the returned order
data and access token out of Gemini. Only the three latest orders appear in a
list. A full order number can match any of the 50 most recent records.
Motorix provides status only, with no courier GPS or ETA. Chat cannot modify orders.
Run `node --test tests/orderTracking.test.mjs` from the frontend folder to
check this flow with mocked responses.

## Local setup

Use Python 3.11 or newer. From the repository root in PowerShell run

```powershell
Set-Location ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Only nonblank settings listed below are read, in descending precedence from the process
environment, `ai-service/.env`, then `backend/.env`. No file is copied or overwritten.
Use single-line assignments. Other commerce settings are ignored. If the key is already
set in the backend file, there is no need to create an AI service environment file.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Required server-side credential. Never place it in React, URLs or version control. |
| `GEMINI_MODEL` | Defaults to `gemini-3.1-flash-lite` if blank. Use a [Gemini text model](https://ai.google.dev/gemini-api/docs/models) available to your project. |
| `GEMINI_TIMEOUT_SECONDS` | Request deadline in seconds, greater than 0 and at most 120. Defaults to 25. |
| `COMMERCE_API_URL` | Public Motorix API base URL. Defaults to `http://127.0.0.1:8000/api/v1`. |

Restart after configuration changes. Keep the commerce server running separately on port 8000.
This machine had a VS Code listener on 127.0.0.1:8001, so the verified local startup command uses a second loopback address.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.2 --port 8001 --no-access-log
```

If 127.0.0.1:8001 is free you may use that address instead. Update the example URLs to match.
The endpoints have no authentication. Keep the service local. Each live chat request sends
the message to Google and can consume quota. Avoid sending secrets or customer personal data.

## Manual checks

From another PowerShell window run

```powershell
$base = 'http://127.0.0.2:8001'
Invoke-RestMethod "$base/health" -NoProxy
$body = @{ message = 'Find brake pads for a 2015 Toyota Aqua. What is in stock?' } | ConvertTo-Json
Invoke-RestMethod "$base/api/v1/chat" -Method Post -ContentType 'application/json' -Body $body -NoProxy
```

`-NoProxy` requires PowerShell 7+. On Windows PowerShell 5.1 omit it and ensure local addresses bypass proxies.
Interactive API documentation is at [Swagger UI](http://127.0.0.2:8001/docs).

Health returns HTTP 200 with `{"status":"ok"}` for an initialized client, or 503 if unavailable.
Health does not contact Google or verify quota. Only a live chat verifies provider access.

Chat accepts a string field named `message`, 1–2000 characters after trimming.
Optional `history` contains up to four objects with `message` and `reply` strings.
The frontend defaults to `VITE_AI_BASE_URL=http://127.0.0.2:8001/api/v1`.
Restart Vite after changing the URL. Only local Vite origins on ports 5173 and 4173
are allowed by CORS. Never put Google credentials in the frontend.
Example clarification response

```json
{"success": true, "reply": "Which make, model and year is your vehicle?"}
```

Search replies include a `products` array with up to three listings, in-stock first.
Each contains `id`, `name`, `sku`, `price_lkr`, `stock` and optionally `fitment`.
Vehicle recommendations check all supplied constraints against the same fitment
record. Confirm engine and chassis details before buying. An empty array means
no match. An unavailable catalogue returns HTTP 503 with `code: catalogue_unavailable`.

Errors return `{"success":false,"detail":"..."}` with a safe message.
HTTP 422 indicates invalid input, 429 a quota or rate limit, 502 a failed or empty
provider reply, 503 missing configuration or unavailable service, and 504 a timeout.
The service does not automatically retry billable requests.

## Offline checks

Tests inject settings and mock the SDK client. They do not send messages or use real credentials.

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\ruff.exe format --check app tests
.\.venv\Scripts\python.exe -m mypy app
```
