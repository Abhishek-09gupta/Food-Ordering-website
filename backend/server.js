require('dotenv').config();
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

app.use(cors({
  origin: [
    'https://tastyhub-frontend.onrender.com',
    'http://localhost:5500',
    'http://127.0.0.1:5500',
  ],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Guest-Id'],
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

async function start() {
  try {
    // Attempt database connection check
    await prisma.$connect();
    console.log('Connected to PostgreSQL database successfully.');

    // Ensure menu data is synced from TheMealDB or database cache
    await ensureMenuData({ forceRefresh: false });
  } catch (err) {
    console.warn('Database initialization warning:', err.message);
    console.warn('Ensure DATABASE_URL is configured correctly in .env.');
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
