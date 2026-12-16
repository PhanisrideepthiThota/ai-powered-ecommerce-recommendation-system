# 🛒 GOTCHU! (LUFFY) — AI-Powered Polyglot E-Commerce Platform

[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.5.0-6DB33F?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![FastAPI](https://img.shields.io/badge/FastAPI-Python-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev)
[![Groq AI](https://img.shields.io/badge/Groq%20AI-openai%2Fgpt--oss--20b-F55036?style=for-the-badge)](https://groq.com/)

> **"Shopping That Gets You."**  
> GOTCHU! is a decoupled, polyglot microservice e-commerce platform combining an offline-trained collaborative filtering & content-similarity engine, a Spring Boot transaction core, a Gemini-orchestrated shopping assistant, and a React + Ant Design storefront.

---

## 🏗️ System Architecture

| Layer | Technology | Directory | Default Port | Responsibilities |
| :--- | :--- | :--- | :---: | :--- |
| **Storefront UI** | React 19, Vite 8, Ant Design 6, Axios | `frontend/` | `5173` | Product discovery, search, cart, Razorpay checkout, wishlists, chat drawer |
| **Core Backend** | Java 17, Spring Boot 3.5, Spring Security (JWT), JPA/H2 | `backend/` | `8081` | Auth, wishlists & gift reservations, Razorpay orders/HMAC verification, Gemini chat orchestration, AI proxy |
| **AI Recommender** | Python, FastAPI, Uvicorn, SciPy CSR, scikit-learn | `ai-recommendation/` | `8000` | Item-based CF (Retailrocket CSR matrix), content cosine similarity, category/trending ranking, catalog search |

```mermaid
graph TD
    React["React Storefront<br>(Vite · Port 5173)"]
    Spring["Spring Boot Backend<br>(Transaction Core · Port 8081)"]
    DB["H2 / PostgreSQL<br>(Relational DB)"]
    FastAPI["FastAPI Recommendation Engine<br>(ML / CSR Matrix · Port 8000)"]
    Groq["Groq AI API<br>(Intent Extraction)"]
    Razorpay["Razorpay Gateway<br>(HMAC-SHA256 Verified)"]

    React -->|Auth, Wishlists, Orders, Chat| Spring
    React -->|Recommendations, Search, Product Details| FastAPI
    Spring -->|JPA / Hibernate| DB
    Spring -->|Recommendation Queries| FastAPI
    Spring -->|Intent Tagging| Groq
    Spring -->|Order Creation & Verification| Razorpay
```

---

## ✨ Key Features

- **Personalized Recommendations**: Item-based collaborative filtering over a Retailrocket sparse CSR interaction matrix (`interaction_matrix.npz`) with trending/category cold-start fallbacks and content-based cosine similarity (`[price, rating]`) per category. Every recommendation includes `rec_score`, `rec_source`, and `rec_reason`.
- **Zero-Trust Conversational Assistant**: `ChatService` prompts Groq (`openai/gpt-oss-20b`) to emit structured tags (`INTENT`, `CATEGORY`, `QUERY`, `MAX_PRICE`) without inventing items, then fetches real products from the FastAPI engine (with a rule-based fallback if the Groq call fails).
- **Wishlist CRUD & Gift Sharing**: Users can create multiple wishlists, toggle public/private visibility with a UUID `shareToken`, share `/wishlist/public/:token`, and allow signed-in guests to reserve gifts.
- **Razorpay Checkout & HMAC-SHA256 Verification**: Creates Razorpay orders via `/api/orders/create` and verifies callbacks server-side in `/api/orders/verify` using `HMAC-SHA256(razorpayOrderId + "|" + razorpayPaymentId, keySecret)`.
- **Stateless JWT Auth**: BCrypt password hashing and JWT (`HS256`) tokens injected automatically by the frontend Axios interceptor.

---

## 📁 Repository Structure

```text
LUFFY/
├── ai-recommendation/       # FastAPI ML recommendation engine, datasets & preprocessing scripts
├── backend/                 # Spring Boot 3.5 REST API, security, Razorpay & Gemini orchestration
├── frontend/                # React + Vite + Ant Design storefront
├── .gitignore
└── README.md
```

---

## ⚡ Local Setup & Execution

Run each service in a separate terminal.

### 1️⃣ AI Recommendation Engine (`ai-recommendation/`)

Requires Python 3.10+.

```powershell
cd ai-recommendation
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python app/main.py
```

*Runs at `http://localhost:8000` (Swagger docs: `http://localhost:8000/docs`, Health: `http://localhost:8000/api/v1/health`).*

> **Optional offline matrix rebuild:** Raw Retailrocket CSVs (`events.csv`, `item_properties.csv`, `category_tree.csv`) are excluded from git due to size. If regenerating the sparse matrix from raw data, run `src/preprocess.py` followed by `src/build_interaction_matrix.py`.

### 2️⃣ Core Backend API (`backend/`)

Requires Java 17+. Uses an in-memory **H2** database by default (no external DB needed for local development).

Set the required environment variables (do not commit real keys):

```powershell
cd backend
$env:JWT_SECRET="<your-base64-or-32char-jwt-secret>"
$env:RAZORPAY_KEY_ID="<your-razorpay-key-id>"
$env:RAZORPAY_KEY_SECRET="<your-razorpay-key-secret>"
$env:GROQ_API_KEY="<your-groq-api-key>"
$env:AI_SERVICE_URL="http://localhost:8000"
.\mvnw.cmd spring-boot:run
```

*Runs at `http://localhost:8081` (H2 Console: `http://localhost:8081/h2-console`, JDBC URL: `jdbc:h2:mem:ecommerce`, username: `sa`, empty password).*

### 3️⃣ Frontend Storefront (`frontend/`)

Requires Node.js 18+.

```powershell
cd frontend
npm install
npm run dev
```

*Runs at `http://localhost:5173`.*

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
| `POST` | `/api/chat` | No | Conversational assistant (`{ message, userId }`) |
| `GET` | `/api/products` | No | List persisted H2 products |
| `GET` | `/api/recommendations/*` | No | Proxy endpoints (`/home`, `/category`, `/similar`, `/trending`, `/search`, `/health`) |
| `POST` | `/api/orders/create` | Yes | Create a Razorpay order using server-computed product prices |
| `POST` | `/api/orders/verify` | Yes | Verify Razorpay HMAC-SHA256 signature & ownership; mark `SUCCESS` / `FAILED` |
| `POST` | `/api/wishlists` | Yes | Create a wishlist |
| `GET` | `/api/wishlists/my` | Yes | List authenticated user's wishlists |
| `PUT` | `/api/wishlists/{id}/visibility` | Yes | Toggle public/private visibility |
| `PUT` | `/api/wishlists/{id}/rename` | Yes | Rename a wishlist |
| `POST` | `/api/wishlists/{id}/items` | Yes | Add product to wishlist |
| `DELETE` | `/api/wishlists/items/{itemId}` | Yes | Remove item from wishlist |
| `GET` | `/api/wishlists/public/{token}` | No | View a public shared wishlist |
| `POST` | `/api/wishlists/items/{itemId}/reserve` | Yes | Reserve a gift item |

---

## 🐳 Production Deployment Notes

### Environment Variables
- **Backend**: `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `GROQ_API_KEY`, `AI_SERVICE_URL`, plus `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` if switching from H2 to PostgreSQL.
- **Frontend**: Update `API_BASE_URL` and `AI_BASE_URL` in `frontend/src/services/api.js` (or externalize via Vite env vars) to point to deployed service URLs.

### Database Migration (H2 → PostgreSQL)
1. Add `org.postgresql:postgresql` (`runtime` scope) to `backend/pom.xml`.
2. Configure `spring.datasource.url`, `spring.datasource.driver-class-name=org.postgresql.Driver`, and `PostgreSQLDialect` in `application.properties` or environment overrides.

### Containerization (Docker / Cloud Run)
Each service can be containerized independently:
- `ai-recommendation/`: Python 3.10-slim image installing `requirements.txt` and running `python app/main.py` (port `8000`).
- `backend/`: Multi-stage Maven (`maven:3.9-eclipse-temurin-17`) build + `eclipse-temurin:17-jre-jammy` runtime executing the packaged JAR (port `8081`).
- `frontend/`: Multi-stage Node build (`npm ci && npm run build`) served via Nginx (`dist/` on port `80`).
