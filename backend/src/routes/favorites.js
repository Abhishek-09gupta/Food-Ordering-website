const express = require('express');
const prisma = require('../prisma');
const { identify } = require('../middleware/auth');
const { formatMenuItem } = require('../utils/format');

const router = express.Router();
router.use(identify);

router.get('/', async (req, res) => {
  try {
    const favorites = await prisma.favorite.findMany({
      where: { ownerKey: req.ownerKey },
      include: { menuItem: true },
      orderBy: { createdAt: 'desc' },
    });

    const items = favorites
      .filter((f) => f.menuItem)
      .map((f) => formatMenuItem(f.menuItem));

    res.json(items);
  } catch (err) {
    console.error('Fetch favorites error:', err);
    res.status(500).json({ error: 'Failed to retrieve favorites' });
  }
});

router.post('/:itemId', async (req, res) => {
  try {
    const itemId = parseInt(req.params.itemId, 10);
    if (isNaN(itemId)) return res.status(400).json({ error: 'Invalid itemId' });

    const item = await prisma.menuItem.findUnique({ where: { id: itemId } });
    if (!item) return res.status(404).json({ error: 'Menu item not found' });

    const userId = req.user ? String(req.user.id) : null;

    const existing = await prisma.favorite.findUnique({
      where: {
        ownerKey_menuItemId: {
          ownerKey: req.ownerKey,
          menuItemId: itemId,
        },
      },
    });

    if (existing) {
      await prisma.favorite.delete({ where: { id: existing.id } });
    } else {
      await prisma.favorite.create({
        data: {
          ownerKey: req.ownerKey,
          userId,
          menuItemId: itemId,
        },
      });
    }

    const allFavs = await prisma.favorite.findMany({
      where: { ownerKey: req.ownerKey },
      select: { menuItemId: true },
    });

    res.json({ favorites: allFavs.map((f) => f.menuItemId) });
  } catch (err) {
    console.error('Toggle favorite error:', err);
    res.status(500).json({ error: 'Failed to toggle favorite' });
  }
});

module.exports = router;
