const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function migrate() {
  const dbPath = path.join(__dirname, '..', 'data', 'db.json');
  if (!fs.existsSync(dbPath)) {
    console.log('No db.json found at', dbPath);
    return;
  }

  console.log('Reading Lowdb data from:', dbPath);
  const rawData = fs.readFileSync(dbPath, 'utf-8');
  let data;
  try {
    data = JSON.parse(rawData);
  } catch (err) {
    console.error('Failed to parse db.json:', err.message);
    return;
  }

  console.log('Beginning migration to PostgreSQL...');

  // 1. Categories
  if (Array.isArray(data.categories)) {
    console.log(`Migrating ${data.categories.length} categories...`);
    for (const cat of data.categories) {
      if (!cat.id) continue;
      await prisma.category.upsert({
        where: { id: cat.id },
        update: {
          name: cat.name || cat.id,
          icon: cat.icon || '🍽️',
        },
        create: {
          id: cat.id,
          name: cat.name || cat.id,
          icon: cat.icon || '🍽️',
        },
      });
    }
  }

  // 2. Restaurants
  if (Array.isArray(data.restaurants)) {
    console.log(`Migrating ${data.restaurants.length} restaurants...`);
    for (const rest of data.restaurants) {
      if (!rest.id) continue;
      await prisma.restaurant.upsert({
        where: { id: rest.id },
        update: {
          name: rest.name,
          cuisine: rest.cuisine || rest.name,
          rating: rest.rating ? parseFloat(rest.rating) : 4.0,
          time: rest.time || '20-30 min',
          emoji: rest.emoji || '🍽️',
        },
        create: {
          id: rest.id,
          name: rest.name,
          cuisine: rest.cuisine || rest.name,
          rating: rest.rating ? parseFloat(rest.rating) : 4.0,
          time: rest.time || '20-30 min',
          emoji: rest.emoji || '🍽️',
        },
      });
    }
  }

  // 3. Menu Items
  if (Array.isArray(data.menuItems)) {
    console.log(`Migrating ${data.menuItems.length} menu items...`);
    for (const item of data.menuItems) {
      if (!item.id) continue;

      // Ensure Category exists
      if (item.cat) {
        await prisma.category.upsert({
          where: { id: item.cat },
          update: {},
          create: { id: item.cat, name: item.cat, icon: item.emoji || '🍽️' },
        });
      }

      // Ensure Restaurant exists
      const restId = item.restId || 1;
      await prisma.restaurant.upsert({
        where: { id: restId },
        update: {},
        create: { id: restId, name: item.rest || 'Kitchen', cuisine: item.rest || 'Multi', rating: 4.2 },
      });

      await prisma.menuItem.upsert({
        where: { id: item.id },
        update: {
          name: item.name,
          cat: item.cat,
          restId: restId,
          rest: item.rest || 'Kitchen',
          price: item.price ? Number(item.price) : 199,
          rating: item.rating ? parseFloat(item.rating) : 4.0,
          image: item.image || '',
          emoji: item.emoji || '🍽️',
          veg: !!item.veg,
          popular: !!item.popular,
          source: item.source || 'themealdb',
        },
        create: {
          id: item.id,
          name: item.name,
          cat: item.cat,
          restId: restId,
          rest: item.rest || 'Kitchen',
          price: item.price ? Number(item.price) : 199,
          rating: item.rating ? parseFloat(item.rating) : 4.0,
          image: item.image || '',
          emoji: item.emoji || '🍽️',
          veg: !!item.veg,
          popular: !!item.popular,
          source: item.source || 'themealdb',
        },
      });
    }
  }

  // 4. Users
  const userMap = new Map();
  if (Array.isArray(data.users)) {
    console.log(`Migrating ${data.users.length} users...`);
    for (const u of data.users) {
      if (!u.email) continue;
      const strId = String(u.id);
      const user = await prisma.user.upsert({
        where: { email: u.email.toLowerCase() },
        update: {
          name: u.name,
          passwordHash: u.passwordHash,
        },
        create: {
          id: strId,
          name: u.name,
          email: u.email.toLowerCase(),
          passwordHash: u.passwordHash,
          createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
        },
      });
      userMap.set(strId, user.id);
      userMap.set(`user:${strId}`, user.id);
      userMap.set(`user:${user.id}`, user.id);
    }
  }

  // 5. Carts
  if (data.carts && typeof data.carts === 'object') {
    console.log('Migrating shopping carts...');
    for (const [ownerKey, lines] of Object.entries(data.carts)) {
      if (!Array.isArray(lines) || lines.length === 0) continue;

      let userId = null;
      if (ownerKey.startsWith('user:')) {
        const rawUserId = ownerKey.slice(5);
        userId = userMap.get(rawUserId) || null;
      }

      const cart = await prisma.cart.upsert({
        where: { ownerKey },
        update: { userId },
        create: { ownerKey, userId },
      });

      for (const line of lines) {
        if (!line.itemId) continue;
        const exists = await prisma.menuItem.findUnique({ where: { id: line.itemId } });
        if (!exists) continue;

        await prisma.cartItem.upsert({
          where: {
            cartId_menuItemId: {
              cartId: cart.id,
              menuItemId: line.itemId,
            },
          },
          update: { qty: line.qty || 1 },
          create: {
            cartId: cart.id,
            menuItemId: line.itemId,
            qty: line.qty || 1,
          },
        });
      }
    }
  }

  // 6. Favorites
  if (data.favorites && typeof data.favorites === 'object') {
    console.log('Migrating favorites...');
    for (const [ownerKey, itemIds] of Object.entries(data.favorites)) {
      if (!Array.isArray(itemIds)) continue;

      let userId = null;
      if (ownerKey.startsWith('user:')) {
        const rawUserId = ownerKey.slice(5);
        userId = userMap.get(rawUserId) || null;
      }

      for (const itemId of itemIds) {
        const exists = await prisma.menuItem.findUnique({ where: { id: itemId } });
        if (!exists) continue;

        await prisma.favorite.upsert({
          where: {
            ownerKey_menuItemId: {
              ownerKey,
              menuItemId: itemId,
            },
          },
          update: {},
          create: {
            ownerKey,
            userId,
            menuItemId: itemId,
          },
        });
      }
    }
  }

  // 7. Orders
  if (Array.isArray(data.orders)) {
    console.log(`Migrating ${data.orders.length} orders...`);
    for (const ord of data.orders) {
      if (!ord.id) continue;

      let userId = null;
      if (ord.ownerKey && ord.ownerKey.startsWith('user:')) {
        const rawUserId = ord.ownerKey.slice(5);
        userId = userMap.get(rawUserId) || null;
      }

      const totals = ord.totals || {};
      const subtotal = totals.subtotal ? Number(totals.subtotal) : 0;
      const deliveryFee = totals.deliveryFee ? Number(totals.deliveryFee) : 29;
      const tax = totals.tax ? Number(totals.tax) : 0;
      const total = totals.total ? Number(totals.total) : subtotal + deliveryFee + tax;

      // Upsert order
      const order = await prisma.order.upsert({
        where: { id: ord.id },
        update: {
          status: ord.status || 'placed',
          cancelledAt: ord.cancelledAt ? new Date(ord.cancelledAt) : null,
        },
        create: {
          id: ord.id,
          ownerKey: ord.ownerKey || (userId ? `user:${userId}` : 'guest:unknown'),
          userId,
          status: ord.status || 'placed',
          subtotal,
          deliveryFee,
          tax,
          total,
          payment: ord.payment || 'cod',
          createdAt: ord.createdAt ? new Date(ord.createdAt) : new Date(),
          cancelledAt: ord.cancelledAt ? new Date(ord.cancelledAt) : null,
        },
      });

      // Migrate Address
      if (ord.address) {
        await prisma.address.upsert({
          where: { orderId: order.id },
          update: {
            name: ord.address.name || '',
            phone: ord.address.phone || '',
            line1: ord.address.line1 || '',
            line2: ord.address.line2 || '',
            city: ord.address.city || '',
            pin: ord.address.pin || '',
            notes: ord.address.notes || '',
          },
          create: {
            orderId: order.id,
            userId,
            name: ord.address.name || '',
            phone: ord.address.phone || '',
            line1: ord.address.line1 || '',
            line2: ord.address.line2 || '',
            city: ord.address.city || '',
            pin: ord.address.pin || '',
            notes: ord.address.notes || '',
          },
        });
      }

      // Migrate Payment record
      await prisma.payment.upsert({
        where: { id: `pay_${order.id}` },
        update: {},
        create: {
          id: `pay_${order.id}`,
          orderId: order.id,
          method: ord.payment || 'cod',
          status: ord.status === 'delivered' ? 'completed' : 'pending',
          amount: total,
        },
      });

      // Migrate Delivery tracking record
      await prisma.delivery.upsert({
        where: { orderId: order.id },
        update: {
          status: ord.status || 'placed',
          currentStep: ord.tracking?.current || ord.status || 'placed',
        },
        create: {
          orderId: order.id,
          status: ord.status || 'placed',
          currentStep: ord.tracking?.current || ord.status || 'placed',
          completedSteps: ord.tracking?.steps?.filter((s) => s.completed).map((s) => s.key) || [],
        },
      });

      // Migrate Order Items
      if (Array.isArray(ord.items)) {
        for (const item of ord.items) {
          const qty = item.qty || 1;
          const price = item.price ? Number(item.price) : 0;
          const lineTotal = item.lineTotal ? Number(item.lineTotal) : price * qty;

          // Check if item exists in menuItem
          const menuItemExists = item.id ? await prisma.menuItem.findUnique({ where: { id: item.id } }) : null;

          await prisma.orderItem.create({
            data: {
              orderId: order.id,
              menuItemId: menuItemExists ? item.id : null,
              name: item.name || 'Dish',
              cat: item.cat || null,
              restId: item.restId || null,
              rest: item.rest || null,
              price,
              rating: item.rating ? parseFloat(item.rating) : null,
              image: item.image || '',
              emoji: item.emoji || '🍽️',
              veg: !!item.veg,
              popular: !!item.popular,
              source: item.source || 'themealdb',
              qty,
              lineTotal,
            },
          });
        }
      }
    }
  }

  // 8. Meta
  if (data.meta && data.meta.lastSync) {
    await prisma.syncMeta.upsert({
      where: { key: 'lastSync' },
      update: { value: String(data.meta.lastSync) },
      create: { key: 'lastSync', value: String(data.meta.lastSync) },
    });
  }

  console.log('Migration from Lowdb to PostgreSQL completed successfully!');
}

migrate()
  .catch((err) => {
    console.error('Migration failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
