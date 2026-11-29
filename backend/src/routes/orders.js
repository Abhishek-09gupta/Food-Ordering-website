const express = require('express');
const prisma = require('../prisma');
const { identify } = require('../middleware/auth');
const { getCartWithTotals } = require('./cart');
const { formatOrder, buildTracking } = require('../utils/format');

const router = express.Router();
router.use(identify);

router.post('/', async (req, res) => {
  try {
    const { address, payment } = req.body || {};
    if (!address || !address.name || !address.phone || !address.line1 || !address.city || !address.pin) {
      return res.status(400).json({ error: 'Complete delivery address is required' });
    }
    if (!payment) {
      return res.status(400).json({ error: 'Payment method is required' });
    }

    const cartData = await getCartWithTotals(req.ownerKey);
    if (!cartData.items || cartData.items.length === 0) {
      return res.status(400).json({ error: 'Cart is empty' });
    }

    const orderId = 'ORD' + Date.now();
    const userId = req.user ? String(req.user.id) : null;

    const createdOrder = await prisma.$transaction(async (tx) => {
      // 1. Create order
      const ord = await tx.order.create({
        data: {
          id: orderId,
          ownerKey: req.ownerKey,
          userId,
          status: 'placed',
          subtotal: cartData.totals.subtotal,
          deliveryFee: cartData.totals.deliveryFee,
          tax: cartData.totals.tax,
          total: cartData.totals.total,
          payment: String(payment),
          items: {
            create: cartData.items.map((item) => ({
              menuItemId: item.id,
              name: item.name,
              cat: item.cat || null,
              restId: item.restId || null,
              rest: item.rest || null,
              price: item.price,
              rating: item.rating !== null && item.rating !== undefined ? item.rating : null,
              image: item.image || '',
              emoji: item.emoji || '🍽️',
              veg: !!item.veg,
              popular: !!item.popular,
              source: item.source || 'themealdb',
              qty: item.qty,
              lineTotal: item.lineTotal,
            })),
          },
          address: {
            create: {
              userId,
              name: String(address.name).trim(),
              phone: String(address.phone).trim(),
              line1: String(address.line1).trim(),
              line2: address.line2 ? String(address.line2).trim() : '',
              city: String(address.city).trim(),
              pin: String(address.pin).trim(),
              notes: address.notes ? String(address.notes).trim() : '',
            },
          },
          payments: {
            create: {
              method: String(payment),
              status: payment === 'cod' ? 'pending' : 'completed',
              amount: cartData.totals.total,
            },
          },
          delivery: {
            create: {
              status: 'placed',
              estimatedTime: '25-35 min',
              currentStep: 'placed',
              completedSteps: ['placed'],
            },
          },
        },
        include: {
          items: true,
          address: true,
          payments: true,
          delivery: true,
        },
      });

      // 2. Clear user cart
      const cart = await tx.cart.findUnique({
        where: { ownerKey: req.ownerKey },
      });
      if (cart) {
        await tx.cartItem.deleteMany({
          where: { cartId: cart.id },
        });
      }

      return ord;
    });

    res.status(201).json(formatOrder(createdOrder));
  } catch (err) {
    console.error('Create order error:', err);
    res.status(500).json({ error: 'Failed to place order' });
  }
});

router.get('/', async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: { ownerKey: req.ownerKey },
      include: {
        items: true,
        address: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(orders.map(formatOrder));
  } catch (err) {
    console.error('Fetch orders error:', err);
    res.status(500).json({ error: 'Failed to retrieve orders' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const order = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        ownerKey: req.ownerKey,
      },
      include: {
        items: true,
        address: true,
      },
    });

    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(formatOrder(order));
  } catch (err) {
    console.error('Fetch order error:', err);
    res.status(500).json({ error: 'Failed to retrieve order' });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const { action } = req.body || {};
    const existing = await prisma.order.findFirst({
      where: {
        id: req.params.id,
        ownerKey: req.ownerKey,
      },
      include: {
        items: true,
        address: true,
        delivery: true,
      },
    });

    if (!existing) return res.status(404).json({ error: 'Order not found' });

    if (action === 'cancel') {
      if (existing.status === 'cancelled') {
        return res.status(400).json({ error: 'Order is already cancelled' });
      }
      if (existing.status === 'delivered') {
        return res.status(400).json({ error: 'Delivered orders cannot be cancelled' });
      }

      const updated = await prisma.$transaction(async (tx) => {
        await tx.delivery.updateMany({
          where: { orderId: existing.id },
          data: {
            status: 'cancelled',
            currentStep: 'cancelled',
          },
        });

        return tx.order.update({
          where: { id: existing.id },
          data: {
            status: 'cancelled',
            cancelledAt: new Date(),
          },
          include: {
            items: true,
            address: true,
          },
        });
      });

      return res.json(formatOrder(updated));
    }

    if (action === 'track') {
      const nextStatus =
        existing.status === 'placed'
          ? 'confirmed'
          : existing.status === 'confirmed'
            ? 'preparing'
            : existing.status === 'preparing'
              ? 'on-the-way'
              : existing.status === 'on-the-way'
                ? 'delivered'
                : existing.status;

      const updated = await prisma.$transaction(async (tx) => {
        await tx.delivery.updateMany({
          where: { orderId: existing.id },
          data: {
            status: nextStatus,
            currentStep: nextStatus,
          },
        });

        return tx.order.update({
          where: { id: existing.id },
          data: { status: nextStatus },
          include: {
            items: true,
            address: true,
          },
        });
      });

      return res.json(formatOrder(updated));
    }

    return res.status(400).json({ error: 'Unsupported action' });
  } catch (err) {
    console.error('Update order error:', err);
    res.status(500).json({ error: 'Failed to update order' });
  }
});

module.exports = router;
module.exports.buildTracking = buildTracking;
