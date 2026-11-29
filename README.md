# TastyHub — Food Ordering Website

TastyHub is a full-stack food ordering platform featuring a live-backed catalog, curated cuisines, modern storefront UI, cart management, user authentication, and a complete order tracking flow.

The backend has been migrated from Lowdb (JSON file storage) to an enterprise-grade **PostgreSQL** relational database using **Prisma ORM**, while maintaining 100% backward compatibility with the existing frontend.

---

## Architecture & Technology Stack

- **Backend**: Node.js, Express.js 5
- **Database & ORM**: PostgreSQL, Prisma ORM 6
- **Authentication**: JWT (JSON Web Tokens) with `bcryptjs` password hashing
- **Catalog Sync**: TheMealDB live sync with local fallback seeding
- **Frontend**: Vanilla JavaScript (ES6+), CSS3 modern responsive UI, HTML5

---

## Relational Database Schema (Prisma)

The database schema is fully normalized and includes the following models:

1. **User (`users`)**: Primary account store with unique email constraint, hashed passwords, and relations to carts, favorites, orders, addresses, and reviews.
2. **Restaurant (`restaurants`)**: Curated regional kitchens (Indian, Chinese, French, Russian, American) with ratings, delivery time estimates, and cuisine branding.
3. **Category (`categories`)**: Dish classifications (Chicken, Seafood, Vegetarian, Dessert, Breakfast) with icon emojis.
4. **MenuItem (`menu_items`)**: Catalog dishes with decimal pricing (`DECIMAL(10,2)`), ratings, dietary flags (veg/nonveg), popularity tags, and foreign keys to Category and Restaurant.
5. **Cart (`carts`)**: Persistent shopping carts identified by `ownerKey` (`user:<id>` for authenticated users or `guest:<id>` for guests).
6. **CartItem (`cart_items`)**: Line items referencing `MenuItem` with unique `[cartId, menuItemId]` constraint and cascade deletion.
7. **Favorite (`favorites`)**: Bookmarked dishes per `ownerKey` with unique `[ownerKey, menuItemId]` constraint.
8. **Order (`orders`)**: Order records capturing status (`placed`, `confirmed`, `preparing`, `on-the-way`, `delivered`, `cancelled`), subtotal, delivery fee, tax, and total.
9. **OrderItem (`order_items`)**: Order line snapshots preserving dish names, prices, and line totals at time of purchase.
10. **Address (`addresses`)**: Delivery recipient, phone number, address lines, city, and PIN code.
11. **Payment (`payments`)**: Payment records capturing method (`cod`, `upi`, `card`), status, and monetary amount.
12. **Delivery (`deliveries`)**: Multi-step delivery progress tracking.
13. **Review (`reviews`)**: User dish ratings and feedback.
14. **SyncMeta (`sync_meta`)**: Metadata timestamps for catalog synchronization.

---

## Project Structure

```text
TastyHub/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma              # Prisma schema definition
│   │   ├── seed.js                    # Database seed script
│   │   ├── migrateFromLowdb.js        # Lowdb db.json to PostgreSQL migration script
│   │   └── migrations/
│   │       └── 20261129000000_init/   # Baseline PostgreSQL migration SQL
│   ├── src/
│   │   ├── db.js                      # Database & sync initialization
│   │   ├── prisma.js                  # Shared PrismaClient singleton
│   │   ├── mealdbClient.js            # TheMealDB HTTP client
│   │   ├── sync.js                    # Catalog synchronization logic
│   │   ├── fallbackSeed.js            # Offline fallback dataset
│   │   ├── middleware/
│   │   │   └── auth.js                # JWT & Guest identification middleware
│   │   ├── utils/
│   │   │   └── format.js              # Backward-compatible data formatters
│   │   └── routes/
│   │       ├── auth.js                # Signup, login, password reset, me
│   │       ├── restaurants.js         # Restaurant listing & lookup
│   │       ├── menu.js                # Menu search, filtering & sync
│   │       ├── cart.js                # Shopping cart operations
│   │       ├── favorites.js           # Favorites toggle & retrieval
│   │       └── orders.js              # Order placement, history & tracking
│   ├── data/
│   │   └── db.json                    # Original Lowdb data (for reference & migration)
│   ├── test/
│   │   └── sanity.js                  # Regression & sanity test suite
│   ├── .env.example                   # Environment variable template
│   ├── package.json
│   └── server.js                      # Express application entrypoint
└── frontend/
    ├── css/style.css
    ├── image/logo.png
    ├── js/app.js
    └── index.html
```

---

## Getting Started

### 1. Environment Configuration

Copy the example environment file inside `backend/`:

```bash
cd backend
cp .env.example .env
```

Configure your PostgreSQL connection string in `backend/.env`:

```env
PORT=4000
NODE_ENV=development
JWT_SECRET=your-secure-random-jwt-secret
DATABASE_URL="postgresql://username:password@localhost:5432/tastyhub?schema=public"
```

### 2. Install Dependencies & Generate Prisma Client

```bash
cd backend
npm install
npm run prisma:generate
```

### 3. Apply Database Migrations

Apply the migration schema to your PostgreSQL database:

```bash
npm run prisma:migrate
```

*(For local development with shadow database, `npx prisma migrate dev` can also be used).*

### 4. Seed the Database

Populate initial categories, restaurants, and menu items:

```bash
npm run db:seed
```

### 5. Migrate Existing Data from Lowdb (Optional)

If you have existing users, carts, or orders in `backend/data/db.json` from earlier testing:

```bash
npm run db:migrate-lowdb
```

### 6. Start the Backend Server

```bash
npm start
```

The API will start on `http://localhost:4000` (or the configured `PORT`).

### 7. Run the Frontend

Open a new terminal and serve the `frontend/` directory:

```bash
cd frontend
python -m http.server 5500
```

Open `http://localhost:5500` in your web browser.

---

## Render Deployment Guide

### 1. Create a PostgreSQL Database on Render

1. Log into your [Render Dashboard](https://dashboard.render.com).
2. Click **New +** and select **PostgreSQL**.
3. Name your database (e.g. `tastyhub-db`).
4. Select your preferred region (choose the same region as your Web Service).
5. Click **Create Database**.
6. Once provisioned, locate the **Connections** panel:
   - Copy the **Internal Database URL** (e.g. `postgresql://tastyhub_user:...@dpg-...-a/tastyhub`).
   *(Use Internal URL for services hosted on Render; it is faster and incurs no egress charges).*

### 2. Configure the Web Service on Render

1. In Render, select your **TastyHub Backend** Web Service (or create a **New Web Service** pointing to your repository).
2. Configure service settings:
   - **Root Directory**: `backend` (if repository contains both frontend and backend)
   - **Environment**: `Node`
   - **Build Command**:
     ```bash
     npm install && npm run build && npm run prisma:migrate
     ```
   - **Start Command**:
     ```bash
     npm start
     ```
3. In the **Environment Variables** tab, add:
   - `DATABASE_URL`: Your Render PostgreSQL **Internal Database URL**
   - `JWT_SECRET`: A strong, randomly generated string
   - `NODE_ENV`: `production`

### 3. Deploy & Verify

- Trigger a deploy or push to your repository.
- During build, Render will:
  1. Install dependencies.
  2. Generate the Prisma Client (`prisma generate`).
  3. Deploy the PostgreSQL schema migration (`prisma migrate deploy`).
- Check the deployment logs to verify `TastyHub API running on port ...` and `Connected to PostgreSQL database successfully`.
- Test the health endpoint: `https://<your-render-app>.onrender.com/api/health` — it will return:
  ```json
  { "ok": true, "database": "connected" }
  ```

---

## Backend API Specification

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `POST` | `/api/auth/signup` | Public | Register new account (`name`, `email`, `password`) |
| `POST` | `/api/auth/login` | Public | Authenticate and obtain JWT token |
| `POST` | `/api/auth/forgot-password` | Public | Reset account password |
| `GET` | `/api/auth/me` | Bearer Token | Retrieve authenticated user profile |
| `GET` | `/api/restaurants` | Public | List all curated kitchens |
| `GET` | `/api/restaurants/:id` | Public | Get kitchen details by ID |
| `GET` | `/api/menu/categories` | Public | List food categories |
| `GET` | `/api/menu` | Public | Browse catalog (supports `category`, `search`, `popular`) |
| `GET` | `/api/menu/:id` | Public | Get single dish details by ID |
| `POST` | `/api/menu/sync` | Public | Force catalog synchronization from TheMealDB |
| `GET` | `/api/cart` | Token / Guest ID | Retrieve active cart with calculated totals |
| `POST` | `/api/cart` | Token / Guest ID | Add item to cart (`itemId`, `qty`) |
| `PUT` | `/api/cart/:itemId` | Token / Guest ID | Update item quantity (`qty`) |
| `DELETE`| `/api/cart/:itemId` | Token / Guest ID | Remove single item from cart |
| `DELETE`| `/api/cart` | Token / Guest ID | Clear entire cart |
| `GET` | `/api/favorites` | Token / Guest ID | List bookmarked dishes |
| `POST` | `/api/favorites/:itemId` | Token / Guest ID | Toggle dish in favorites |
| `POST` | `/api/orders` | Token / Guest ID | Place order (`address`, `payment`) |
| `GET` | `/api/orders` | Token / Guest ID | Retrieve order history in reverse chronological order |
| `GET` | `/api/orders/:id` | Token / Guest ID | Get order details with live tracking steps |
| `PATCH`| `/api/orders/:id` | Token / Guest ID | Advance tracking status or cancel order |
| `GET` | `/api/health` | Public | Healthcheck and PostgreSQL connectivity verification |
