const express = require('express');
const prisma = require('../prisma');
const { identify } = require('../middleware/auth');
const { formatMenuItem } = require('../utils/format');

const router = express.Router();
router.use(identify);

const DELIVERY_FEE = 29;
const TAX_RATE = 0.05;

async function getCartWithTotals(ownerKey) {
  const cart = await prisma.cart.findUnique({
    where: { ownerKey },
    include: {
      items: {
        include: { menuItem: true },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  const rawLines = cart ? cart.items : [];
  const items = rawLines
    .filter((line) => line.menuItem)
    .map((line) => {
      const formatted = formatMenuItem(line.menuItem);
      const lineTotal = formatted.price * line.qty;
      return {
        ...formatted,
        qty: line.qty,
        lineTotal,
      };
    });

  const subtotal = items.reduce((sum, l) => sum + l.lineTotal, 0);
  const deliveryFee = items.length > 0 ? DELIVERY_FEE : 0;
  const tax = Math.round(subtotal * TAX_RATE);
  const total = subtotal + deliveryFee + tax;
  const totals = { subtotal, deliveryFee, tax, total };

  return { items, totals };
}

router.get('/', async (req, res) => {
  try {
    const data = await getCartWithTotals(req.ownerKey);
    res.json(data);
  } catch (err) {
    console.error('Get cart error:', err);
    res.status(500).json({ error: 'Failed to retrieve cart' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { itemId, qty = 1 } = req.body || {};
    const parsedId = parseInt(itemId, 10);
    const parsedQty = Math.max(1, parseInt(qty, 10) || 1);

    if (isNaN(parsedId)) {
      return res.status(400).json({ error: 'Valid itemId is required' });
    }

    const item = await prisma.menuItem.findUnique({
      where: { id: parsedId },
    });
    if (!item) {
      return res.status(404).json({ error: 'Menu item not found' });
    }

    const userId = req.user ? String(req.user.id) : null;

    // Use transaction to ensure cart and cartItem are atomic
    await prisma.$transaction(async (tx) => {
      const cart = await tx.cart.upsert({
        where: { ownerKey: req.ownerKey },
        update: { userId: userId || undefined },
        create: { ownerKey: req.ownerKey, userId },
      });

      await tx.cartItem.upsert({
        where: {
          cartId_menuItemId: {
            cartId: cart.id,
            menuItemId: item.id,
          },
        },
        update: {
          qty: { increment: parsedQty },
        },
        create: {
          cartId: cart.id,
          menuItemId: item.id,
          qty: parsedQty,
        },
      });
    });

    const data = await getCartWithTotals(req.ownerKey);
    res.status(201).json(data);
  } catch (err) {
    console.error('Add to cart error:', err);
    res.status(500).json({ error: 'Failed to add item to cart' });
  }
});

router.put('/:itemId', async (req, res) => {
  try {
    const itemId = parseInt(req.params.itemId, 10);
    if (isNaN(itemId)) return res.status(400).json({ error: 'Invalid itemId' });

    const qty = parseInt(req.body?.qty, 10);
    if (isNaN(qty)) return res.status(400).json({ error: 'Quantity is required' });

    const cart = await prisma.cart.findUnique({
      where: { ownerKey: req.ownerKey },
    });

    if (qty <= 0) {
      if (cart) {
        await prisma.cartItem.deleteMany({
          where: { cartId: cart.id, menuItemId: itemId },
        });
      }
    } else {
      if (!cart) return res.status(404).json({ error: 'Item not in cart' });

      const existing = await prisma.cartItem.findUnique({
        where: {
          cartId_menuItemId: {
            cartId: cart.id,
            menuItemId: itemId,
          },
        },
      });
      if (!existing) return res.status(404).json({ error: 'Item not in cart' });

      await prisma.cartItem.update({
        where: { id: existing.id },
        data: { qty },
      });
    }

    const data = await getCartWithTotals(req.ownerKey);
    res.json(data);
  } catch (err) {
    console.error('Update cart item error:', err);
    res.status(500).json({ error: 'Failed to update item quantity' });
  }
});

router.delete('/:itemId', async (req, res) => {
  try {
    const itemId = parseInt(req.params.itemId, 10);
    if (isNaN(itemId)) return res.status(400).json({ error: 'Invalid itemId' });

    const cart = await prisma.cart.findUnique({
      where: { ownerKey: req.ownerKey },
    });
    if (cart) {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id, menuItemId: itemId },
      });
    }

    const data = await getCartWithTotals(req.ownerKey);
    res.json(data);
  } catch (err) {
    console.error('Delete cart item error:', err);
    res.status(500).json({ error: 'Failed to remove item from cart' });
  }
});

router.delete('/', async (req, res) => {
  try {
    const cart = await prisma.cart.findUnique({
      where: { ownerKey: req.ownerKey },
    });
    if (cart) {
      await prisma.cartItem.deleteMany({
        where: { cartId: cart.id },
      });
    }

    res.json({
      items: [],
      totals: { subtotal: 0, deliveryFee: 0, tax: 0, total: 0 },
    });
  } catch (err) {
    console.error('Clear cart error:', err);
    res.status(500).json({ error: 'Failed to clear cart' });
  }
});

module.exports = router;
module.exports.getCartWithTotals = getCartWithTotals;
