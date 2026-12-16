# 🛒 GOTCHU! — AI-Powered Polyglot E-Commerce Platform

[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5.0-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Groq AI](https://img.shields.io/badge/Groq%20AI-openai%2Fgpt--oss--20b-F55036?style=for-the-badge)](https://groq.com/)

> **"Shopping That Gets You."**
> GOTCHU! (LUFFY) is a decoupled, polyglot microservice e-commerce platform combining an offline-trained collaborative filtering & content-similarity recommendation engine, a Spring Boot transaction core, a Groq-orchestrated shopping assistant, and a React + Ant Design storefront.

---

## 🏗️ System Architecture & Request Flow

| Layer | Technology | Directory | Default Port | Responsibilities |
| :--- | :--- | :--- | :---: | :--- |
| **Storefront UI** | React 19, Vite 8, Ant Design 6, Axios | `frontend/` | `5173` | Catalog browsing, search, cart (`localStorage`), Razorpay checkout modal, wishlists, chat drawer |
| **Core Backend** | Java 17+, Spring Boot 3.5, Spring Security (JWT), JPA/H2 | `backend/` | `8081` | Auth, wishlists & gift reservations, server-priced Razorpay orders & HMAC verification, Groq chat orchestration, AI proxy |
| **AI Recommender** | Python 3.10+, FastAPI, Uvicorn, SciPy CSR, scikit-learn | `ai-recommendation/` | `8000` | Item-based CF (Retailrocket CSR matrix), content cosine similarity, category/trending ranking, catalog search |

```mermaid
graph TD
    React["React Storefront<br>(Vite · Port 5173)"]
    Spring["Spring Boot Backend<br>(Transaction Core · Port 8081)"]
    DB["H2 Database<br>(In-Memory Relational DB)"]
    FastAPI["FastAPI Recommendation Engine<br>(ML / CSR Matrix · Port 8000)"]
    Groq["Groq Chat Completions API<br>(Intent & Filter Extraction)"]
    Razorpay["Razorpay Gateway<br>(Test-Mode Orders & HMAC-SHA256)"]

    React -->|"Auth, Wishlists, Orders, Chat"| Spring
    React -->|"Direct: Recommend, Similar, Search, Product"| FastAPI
    Spring -->|"JPA / Hibernate"| DB
    Spring -->|"Proxy, Chat Fulfillment & Trusted Price Lookup"| FastAPI
    Spring -->|"Intent Tagging"| Groq
    Spring -->|"Order Creation"| Razorpay
```

### Direct Frontend Calls vs. Spring Boot Proxy Calls
- **Direct React → FastAPI (`http://localhost:8000/api/v1`)**: `frontend/src/services/api.js` calls FastAPI directly for homepage recommendations (`/recommend`), category filtering (`/recommend?category=...`), similar products (`/similar`), catalog search (`/search`), and single-product details (`/product/{id}`).
- **React → Spring Boot (`http://localhost:8081/api`)**: Used for JWT auth (`/auth/*`), wishlist CRUD & public gift sharing (`/wishlists/*`), authenticated checkout (`/orders/*`), and chatbot queries (`/chat`).
- **Spring Boot → FastAPI (`RecommendationService`)**:
  - `RecommendationController` also exposes `/api/recommendations/{home,category,similar,trending,search,health}` as a backend proxy to FastAPI.
  - `ChatService` calls FastAPI through `RecommendationService` to fetch real catalog products matching extracted chat intents.
  - `OrderPaymentService` queries `/api/v1/product/{itemId}` (with local `ProductRepository` fallback) so order totals and 18% GST are always computed server-side from trusted catalog prices, ignoring any client-tampered cart prices.

---

## ✨ Key Features

- **Recommendation & Search Engine (`engine.py`)**:
  - **Item-Based Collaborative Filtering (`get_cf_recommendations`)**: Computes dot products between a user's row in the sparse CSR `interaction_matrix` and item-item cosine similarity (`cosine_similarity(interaction_matrix.T)`), masks already-interacted items, maps matrix columns back to catalog items, and pads missing slots with trending items.
  - **Content-Based Similarity (`get_similar_products`)**: Normalizes `[price, rating]` vectors per category (`prices / max_price`, `ratings / max_rating`) and ranks products by pairwise cosine similarity within the same category.
  - **Category & Trending Ranking (`get_category_recommendations`, `get_trending`)**: Case-insensitive category matching (`_resolve_category`), sorted descending by `rating` and normalized by `max_rating`.
  - **Full-Text Search (`search`)**: Substring matching scored by match location (`name = 1.0`, `description = 0.6`, `category = 0.3`).
  - Every returned product includes `rec_score`, `rec_source`, and `rec_reason` for provenance.
- **Groq Intent Extraction + Real Catalog Retrieval**: `ChatService` sends the user's message to Groq (`openai/gpt-oss-20b` by default) with a system prompt instructing it never to invent products or prices and to emit `INTENT`, `CATEGORY`, `QUERY`, and `MAX_PRICE` tags. Spring Boot parses those tags, fetches real items from FastAPI (filtering by `MAX_PRICE` for `PRICE_FILTER`), and returns up to 4 product cards. If `GROQ_API_KEY` is missing or the API fails, `ChatService` falls back to `generateRuleBasedFallback()`.
- **Wishlist CRUD & Gift Sharing**: Authenticated users can create/rename wishlists, add/remove items, toggle public visibility (`shareToken`), share `/wishlist/public/:token`, and allow signed-in guests to reserve gifts on public lists.
- **Authenticated Razorpay Checkout & HMAC-SHA256 Verification**: `/api/orders/create` and `/api/orders/verify` require JWT authentication, calculate `subtotal + 18% GST` on the backend, enforce order ownership, and verify payments via `HMAC-SHA256(razorpayOrderId + "|" + razorpayPaymentId, keySecret)`.
- **Stateless JWT Auth**: BCrypt password hashing and `HS256` JWT tokens injected automatically by the Axios request interceptor.

---

## ⚠️ Known Limitations

1. **Retailrocket-to-Catalog Item ID Mismatch (CF Coverage)**:
   - `ai-recommendation/data/processed/sampled_data.csv` contains `5,000` Retailrocket `item_id`s (`172`–`1407292`) across `2,744` users, whereas the 6 JSON catalog files (`data/*.json`) contain `120` curated products (`101`–`620`).
   - Only **1 item** (`208` — *DSLR Camera Kit*) overlaps between `sampled_data.csv` and the 120 JSON products. Consequently, CF executes on the `(2744, 5000)` matrix (`cf_enabled=True`) but pads most recommendations with `trending` items (explicitly noted in `rec_source` and `rec_reason`). In addition, H2 `user.id` values from registration are passed directly as Retailrocket matrix row indices rather than mapped to real storefront click history.
2. **In-Memory H2 Persistence**:
   - Spring Boot defaults to `jdbc:h2:mem:ecommerce;DB_CLOSE_DELAY=-1;DB_CLOSE_ON_EXIT=FALSE`. Registered users, wishlists, cached products, and orders do not persist across backend restarts.

---

## 📁 Repository Structure

```text
LUFFY/
├── ai-recommendation/
│   ├── app/                      # FastAPI service (main.py, routers/, schemas/, services/engine.py)
│   ├── data/                     # 6 category JSON catalogs + data/processed/{interaction_matrix.npz,sampled_data.csv}
│   ├── src/                      # Offline ETL & sparse matrix scripts (preprocess.py, build_interaction_matrix.py)
│   └── requirements.txt
├── backend/
│   ├── src/                      # Spring Boot 3.5 REST API, JWT security, Razorpay, Groq ChatService, tests
│   ├── .env.example              # Environment variable template (never commit .env)
│   ├── mvnw / mvnw.cmd           # Maven Wrapper
│   └── pom.xml
├── frontend/
│   ├── public/
│   ├── src/                      # React 19 + Vite 8 + Ant Design 6 storefront
│   ├── package.json
│   └── vite.config.js
├── .gitignore
├── LICENSE
└── README.md
```

---

## 🧠 Offline Data Pipeline vs. Online Serving

1. **Offline Pipeline (`ai-recommendation/src/`)** *(already precomputed in `data/processed/`)*:
   - `src/preprocess.py`: Reads raw Retailrocket `data/raw/events.csv`, drops invalid/duplicate rows, keeps `view`, `addtocart`, and `purchase` events, and writes `data/processed/cleaned_data.csv`.
   - `src/build_interaction_matrix.py`: Reads `data/processed/sampled_data.csv`, maps implicit feedback weights (`view=1`, `addtocart=2`, `purchase=3`), builds a SciPy CSR matrix (`users × items`), and saves `data/processed/interaction_matrix.npz`.
   - *Note:* Large raw/intermediate CSVs (`events.csv`, `item_properties.csv`, `cleaned_data.csv`) are excluded via `.gitignore`; `interaction_matrix.npz` and `sampled_data.csv` are included so inference works immediately after cloning.
2. **Online Serving (`ai-recommendation/app/`)**:
   - On FastAPI startup (`lifespan` in `app/main.py`), `RecommendationEngine.load()` loads the 6 `data/*.json` catalogs (`120` products), builds per-category content cosine similarity matrices, and loads `interaction_matrix.npz` + `sampled_data.csv` into memory to serve real-time API queries.

---

## ⚙️ Environment Variables & Secrets

`backend/pom.xml` includes `springboot3-dotenv`, which loads `backend/.env` automatically on startup (you can also export variables in your shell). Copy `backend/.env.example` to `backend/.env` and provide your own values—**never commit `backend/.env` or real keys**:

| Variable | Required? | Default in `application.properties` | Purpose |
| :--- | :---: | :--- | :--- |
| `JWT_SECRET` | Recommended | Dev-only 32+ char fallback | HMAC key for signing/verifying `HS256` JWTs |
| `RAZORPAY_KEY_ID` | For Checkout | *(empty)* | Razorpay test-mode public key (`rzp_test_...`) |
| `RAZORPAY_KEY_SECRET` | For Checkout | *(empty)* | Razorpay test-mode secret for server-side HMAC verification |
| `GROQ_API_KEY` | For AI Chat | *(empty — uses rule fallback)* | Groq API key for `ChatService` intent extraction |
| `GROQ_MODEL` | Optional | `openai/gpt-oss-20b` | Groq chat completion model ID |
| `AI_SERVICE_URL` | Optional | `http://localhost:8000` | Base URL of the FastAPI recommendation service |
| `GEMINI_API_KEY` | Unused (legacy) | *(empty)* | Legacy variable retained in `.env.example` only; `ChatService` uses Groq |

---

## ⚡ Local Setup & Execution

Run each service in a separate terminal.

### Prerequisites
- **Python**: `3.10+` (verified on Python `3.12.4`)
- **Java**: `JDK 17+` (configured for Java `17` in `backend/pom.xml`)
- **Node.js**: `^20.19.0` or `>=22.12.0` (required by Vite `8.0.12`)

### 1️⃣ AI Recommendation Engine (`ai-recommendation/`)

```powershell
cd ai-recommendation
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
*(Alternatively, `python app/main.py` starts the same Uvicorn server on `http://127.0.0.1:8000`.)*

Verify: `http://localhost:8000/api/v1/health` or Swagger UI at `http://localhost:8000/docs`.

### 2️⃣ Core Backend API (`backend/`)

```powershell
cd backend
Copy-Item .env.example .env
# Edit backend/.env with your test Razorpay keys, GROQ_API_KEY, and JWT_SECRET
.\mvnw.cmd spring-boot:run
```
Verify: `http://localhost:8081/api/products` or `http://localhost:8081/api/recommendations/health`.

### 3️⃣ Frontend Storefront (`frontend/`)

```powershell
cd frontend
npm install
npm run dev
```
Verify: `http://localhost:5173`.

---

## 🧪 Testing

```powershell
# Backend unit & integration tests (H2 + MockMvc + Surefire javaagent)
cd backend
.\mvnw.cmd clean test

# Frontend production build (and ESLint check)
cd frontend
npm run build
npm run lint

# FastAPI health & endpoint smoke check (while Uvicorn is running)
Invoke-RestMethod http://127.0.0.1:8000/api/v1/health
Invoke-RestMethod "http://127.0.0.1:8000/api/v1/recommend?user_id=1&top_n=4"
```

---

## 🔌 REST API Overview

### FastAPI Recommendation Service (`http://localhost:8000`)

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/` | Service metadata & endpoint list |
| `GET` | `/api/v1/health` | Engine status, catalog size, categories, CF matrix shape |
| `GET` | `/api/v1/recommend` | Personalized CF or category recommendations (`user_id`, `category`, `top_n`) |
| `GET` | `/api/v1/similar` | Content-based similar products (`item_id`, `top_n`) |
| `GET` | `/api/v1/trending` | Top-rated trending products (`category`, `top_n`) |
| `GET` | `/api/v1/search` | Full-text catalog search (`query`, `top_n`) |
| `GET` | `/api/v1/categories` | List all product categories |
| `GET` | `/api/v1/product/{item_id}` | Single product details |

### Spring Boot Backend (`http://localhost:8081`)

| Method | Endpoint | Auth | Description |
| :--- | :--- | :---: | :--- |
| `POST` | `/api/auth/register` | No | Register a new user account |
| `POST` | `/api/auth/login` | No | Authenticate and issue JWT (`token`, `userId`, `name`) |
| `POST` | `/api/chat` | No | Groq intent extraction + FastAPI catalog lookup (`{ message, userId }`) |
| `GET` | `/api/products` | No | List persisted H2 products |
| `GET` | `/api/recommendations/*` | No | Proxy endpoints (`/home`, `/category`, `/similar`, `/trending`, `/search`, `/health`) |
| `POST` | `/api/orders/create` | Yes | Create Razorpay order using server-computed product prices + 18% GST |
| `POST` | `/api/orders/verify` | Yes | Verify Razorpay HMAC-SHA256 signature & ownership; mark `SUCCESS` / `FAILED` |
| `POST` | `/api/wishlists` | Yes | Create a wishlist |
| `GET` | `/api/wishlists/my` | Yes | List authenticated user's wishlists |
| `PUT` | `/api/wishlists/{id}/visibility` | Yes | Toggle public/private visibility |
| `PUT` | `/api/wishlists/{id}/rename` | Yes | Rename a wishlist |
| `POST` | `/api/wishlists/{id}/items` | Yes | Add product to wishlist |
| `DELETE` | `/api/wishlists/items/{itemId}` | Yes | Remove item from wishlist |
| `GET` | `/api/wishlists/public/{token}` | No | View a public shared wishlist |
| `POST` | `/api/wishlists/items/{itemId}/reserve` | Yes | Reserve a gift item on a public wishlist |

---

## 🛠️ Troubleshooting

- **Backend fails on startup with `DotenvException: Malformed entry`**: On Windows, ensure `backend/.env` is saved as **UTF-8 without BOM** (PowerShell `Set-Content -Encoding UTF8` in PS 5.1 writes a BOM that breaks `dotenv-java`).
- **Checkout returns `503 Service Unavailable`**: Ensure `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set in `backend/.env` or environment variables.
- **Chatbot uses generic rule-based replies**: Set a valid `GROQ_API_KEY` in `backend/.env`; check Spring Boot logs for `[CHAT]`.
- **Vite fails to start or build**: Verify Node.js meets Vite 8's requirement (`^20.19.0 || >=22.12.0`).
- **Port already in use (`8000`, `8081`, `5173`)**: Check active listeners with `Get-NetTCPConnection -LocalPort 8081` (PowerShell) and stop any leftover process.

---

## 🚀 Deployment Notes

Before deploying outside localhost:
1. **Persistent Database**: Replace in-memory H2 in `backend/src/main/resources/application.properties` with a persistent relational DB (e.g., PostgreSQL) and inject datasource credentials via environment variables.
2. **Service URLs & CORS**: Externalize `API_BASE_URL` and `AI_BASE_URL` in `frontend/src/services/api.js` for your deployed domains, and update `allowedOrigins` in `CorsConfig.java` / `application.properties` (and `ai-recommendation/app/main.py` CORS origins).
3. **Secrets**: Set a strong `JWT_SECRET`, live/test Razorpay credentials, and `GROQ_API_KEY` via your hosting platform's secret manager—never commit `.env`.
4. **Independent Services**: Deploy `ai-recommendation/` (Uvicorn on port `8000`), `backend/` (executable Spring Boot JAR via `./mvnw clean package` on port `8081`), and `frontend/` (static `dist/` bundle via `npm run build` served by Nginx/CDN).
