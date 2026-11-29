const express = require('express');
const prisma = require('../prisma');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const restaurants = await prisma.restaurant.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        name: true,
        cuisine: true,
        rating: true,
        time: true,
        emoji: true,
      },
    });
    res.json(restaurants);
  } catch (err) {
    console.error('Fetch restaurants error:', err);
    res.status(500).json({ error: 'Failed to fetch restaurants' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: 'Invalid restaurant ID' });

    const rest = await prisma.restaurant.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        cuisine: true,
        rating: true,
        time: true,
        emoji: true,
      },
    });
    if (!rest) return res.status(404).json({ error: 'Restaurant not found' });
    res.json(rest);
  } catch (err) {
    console.error('Fetch restaurant error:', err);
    res.status(500).json({ error: 'Failed to fetch restaurant' });
  }
});

module.exports = router;
