require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const express = require('express');
const cors = require('cors');

const prisma = require('./src/prisma');
const { ensureMenuData } = require('./src/db');
const authRoutes = require('./src/routes/auth');
const restaurantRoutes = require('./src/routes/restaurants');
const menuRoutes = require('./src/routes/menu');
const cartRoutes = require('./src/routes/cart');
const favoriteRoutes = require('./src/routes/favorites');
const orderRoutes = require('./src/routes/orders');

const app = express();
const PORT = process.env.PORT || 4000;

// Permissive CORS allowing Render frontends, localhost, and custom domains
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, mobile, server-to-server) or any valid origin
    callback(null, true);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Guest-Id'],
  credentials: true,
}));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/restaurants', restaurantRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/favorites', favoriteRoutes);
app.use('/api/orders', orderRoutes);

app.get('/api/health', async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, database: 'connected' });
  } catch (err) {
    res.status(503).json({ ok: false, database: 'disconnected', error: err.message });
  }
});

async function applyMigrationsIfNeeded() {
  try {
    // Check if tables already exist
    await prisma.$queryRaw`SELECT 1 FROM "menu_items" LIMIT 1`;
    console.log('PostgreSQL database tables verified.');
  } catch (err) {
    console.log('Tables not found in PostgreSQL. Applying migrations...');
    let applied = false;
    try {
      execSync('npx prisma migrate deploy', { stdio: 'inherit' });
      applied = true;
      console.log('Prisma migrations deployed successfully.');
    } catch (e) {
      console.warn('npx prisma migrate deploy failed, applying direct SQL migration...');
    }

    if (!applied) {
      try {
        const sqlPath = path.join(__dirname, 'prisma', 'migrations', '20261129000000_init', 'migration.sql');
        if (fs.existsSync(sqlPath)) {
          const sql = fs.readFileSync(sqlPath, 'utf-8');
          await prisma.$executeRawUnsafe(sql);
          console.log('Executed migration.sql directly in PostgreSQL.');
        }
      } catch (sqlErr) {
        console.error('Direct SQL migration execution failed:', sqlErr.message);
      }
    }
  }
}

async function start() {
  try {
    // 1. Verify PostgreSQL connection
    await prisma.$connect();
    console.log('Connected to PostgreSQL database successfully.');

    // 2. Ensure all tables exist in PostgreSQL
    await applyMigrationsIfNeeded();

    // 3. Ensure menu data is synced from TheMealDB or fallback seed
    await ensureMenuData({ forceRefresh: false });
  } catch (err) {
    console.warn('Database initialization warning:', err.message);
    console.warn('Ensure DATABASE_URL is configured correctly.');
  }

  const server = app.listen(PORT, () => {
    console.log(`TastyHub API running on port ${PORT}`);
  });

  const shutdown = async () => {
    console.log('Shutting down gracefully...');
    server.close(async () => {
      await prisma.$disconnect();
      console.log('PostgreSQL client disconnected. Process terminated.');
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start();
