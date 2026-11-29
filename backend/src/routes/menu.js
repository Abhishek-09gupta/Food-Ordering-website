const express = require('express');
const prisma = require('../prisma');
const mealdb = require('../mealdbClient');
const { ensureMenuData } = require('../db');
const { CATEGORIES } = require('../sync');
const { formatMenuItem, enrichImages } = require('../utils/format');

const router = express.Router();

router.get('/categories', async (req, res) => {
  try {
    let categories = await prisma.category.findMany({
      orderBy: { id: 'asc' },
      select: { id: true, name: true, icon: true },
    });
    if (categories.length === 0) {
      await ensureMenuData({ forceRefresh: false });
      categories = await prisma.category.findMany({
        orderBy: { id: 'asc' },
        select: { id: true, name: true, icon: true },
      });
    }
    if (categories.length > 0) {
      return res.json(categories);
    }
    res.json(CATEGORIES);
  } catch (err) {
    console.warn('Could not read categories from DB, using default list:', err.message);
    res.json(CATEGORIES);
  }
});

router.get('/', async (req, res) => {
  try {
    const { category, search, popular } = req.query || {};
    const where = {};

    if (category && category !== 'all') {
      where.cat = String(category);
    }
    if (popular === 'true') {
      where.popular = true;
    }
    if (search) {
      const q = String(search).trim();
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { cat: { contains: q, mode: 'insensitive' } },
        { rest: { contains: q, mode: 'insensitive' } },
      ];
    }

    let items = await prisma.menuItem.findMany({
      where,
      orderBy: [{ popular: 'desc' }, { rating: 'desc' }],
    });

    // If database has 0 items and no filters were applied, auto-seed and reload
    if (items.length === 0 && !search && !category && !popular) {
      console.log('Menu table is empty, triggering automatic menu sync...');
      await ensureMenuData({ forceRefresh: false });
      items = await prisma.menuItem.findMany({
        where,
        orderBy: [{ popular: 'desc' }, { rating: 'desc' }],
      });
    }

    if (search && items.length === 0) {
      try {
        const q = String(search).trim();
        const results = await mealdb.searchMeals(q);
        items = await Promise.all(
          results.slice(0, 8).map(async (meal) => {
            const details = await mealdb.getMealDetails(meal.idMeal).catch(() => null);
            const area = details?.strArea || 'Indian';
            const catName = details?.strCategory || 'Vegetarian';
            const price = 149 + ((meal.idMeal || '1').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 8) * 25;
            return {
              id: parseInt(meal.idMeal, 10),
              name: meal.strMeal,
              cat: catName,
              restId: 1,
              rest: area,
              price,
              rating: 4.4,
              image: meal.strMealThumb,
              emoji: '🍽️',
              veg: catName === 'Vegetarian' || catName === 'Dessert' || catName === 'Breakfast',
              popular: true,
              source: 'themealdb',
            };
          })
        );
      } catch (err) {
        items = [];
      }
    }

    res.json(enrichImages(items.map(formatMenuItem)));
  } catch (err) {
    console.error('Fetch menu error:', err);
    res.status(500).json({ error: 'Failed to fetch menu items' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid item ID' });

    const item = await prisma.menuItem.findUnique({
      where: { id },
    });
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(enrichImages([formatMenuItem(item)])[0]);
  } catch (err) {
    console.error('Fetch menu item error:', err);
    res.status(500).json({ error: 'Failed to fetch menu item' });
  }
});

/** Re-pull fresh data from TheMealDB on demand */
router.post('/sync', async (req, res) => {
  try {
    const result = await ensureMenuData({ forceRefresh: true });
    res.json(result);
  } catch (err) {
    console.error('Sync error:', err);
    res.status(500).json({ error: 'Failed to synchronize menu items', message: err.message });
  }
});

module.exports = router;
