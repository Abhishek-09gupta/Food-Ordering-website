const prisma = require('./prisma');
const { syncFromMealDB, resolveItemImage } = require('./sync');
const fallback = require('./fallbackSeed');

/**
 * Populates categories/restaurants/menuItems into PostgreSQL via Prisma.
 * If data already exists and forceRefresh is false, returns cached count.
 * Otherwise syncs from TheMealDB (or falls back to fallbackSeed.js).
 */
async function ensureMenuData({ forceRefresh = false } = {}) {
  try {
    const existingCount = await prisma.menuItem.count();
    if (existingCount > 0 && !forceRefresh) {
      return { source: 'cache', count: existingCount };
    }
  } catch (err) {
    console.warn('Could not query existing menuItem count:', err.message);
  }

  try {
    console.log('Syncing menu data from TheMealDB...');
    const { categories, restaurants, menuItems: syncedMenuItems } = await syncFromMealDB();
    if (syncedMenuItems.length === 0) throw new Error('MealDB sync returned no items');

    const mergedMenuItems = [];
    const seenItemNames = new Set();
    for (const item of syncedMenuItems) {
      const key = (item.name || '').toLowerCase();
      if (!seenItemNames.has(key)) {
        mergedMenuItems.push(item);
        seenItemNames.add(key);
      }
    }
    for (const item of fallback.menuItems) {
      const key = (item.name || '').toLowerCase();
      if (!seenItemNames.has(key)) {
        mergedMenuItems.push({ ...item, id: item.id + 1000 + mergedMenuItems.length });
        seenItemNames.add(key);
      }
    }

    const resolvedMenuItems = await Promise.all(
      mergedMenuItems.map((item) => resolveItemImage(item, syncedMenuItems))
    );

    // Save Categories
    for (const cat of categories) {
      await prisma.category.upsert({
        where: { id: cat.id },
        update: { name: cat.name, icon: cat.icon || '🍽️' },
        create: { id: cat.id, name: cat.name, icon: cat.icon || '🍽️' },
      });
    }

    // Save Restaurants
    for (const rest of restaurants) {
      await prisma.restaurant.upsert({
        where: { id: rest.id },
        update: {
          name: rest.name,
          cuisine: rest.cuisine,
          rating: rest.rating,
          time: rest.time,
          emoji: rest.emoji || '🍽️',
        },
        create: {
          id: rest.id,
          name: rest.name,
          cuisine: rest.cuisine,
          rating: rest.rating,
          time: rest.time,
          emoji: rest.emoji || '🍽️',
        },
      });
    }

    // Save Menu Items
    for (const item of resolvedMenuItems) {
      await prisma.menuItem.upsert({
        where: { id: item.id },
        update: {
          name: item.name,
          cat: item.cat,
          restId: item.restId,
          rest: item.rest,
          price: item.price,
          rating: item.rating,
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
          restId: item.restId,
          rest: item.rest,
          price: item.price,
          rating: item.rating,
          image: item.image || '',
          emoji: item.emoji || '🍽️',
          veg: !!item.veg,
          popular: !!item.popular,
          source: item.source || 'themealdb',
        },
      });
    }

    // Update SyncMeta
    await prisma.syncMeta.upsert({
      where: { key: 'lastSync' },
      update: { value: new Date().toISOString() },
      create: { key: 'lastSync', value: new Date().toISOString() },
    });

    console.log(`Synced ${mergedMenuItems.length} dishes across ${restaurants.length} kitchens into PostgreSQL.`);
    return { source: 'themealdb', count: mergedMenuItems.length };
  } catch (err) {
    console.warn('Could not sync TheMealDB, attempting to use fallback data:', err.message);

    try {
      const currentCount = await prisma.menuItem.count();
      if (currentCount === 0) {
        for (const cat of fallback.categories) {
          await prisma.category.upsert({
            where: { id: cat.id },
            update: { name: cat.name, icon: cat.icon || '🍽️' },
            create: { id: cat.id, name: cat.name, icon: cat.icon || '🍽️' },
          });
        }
        for (const rest of fallback.restaurants) {
          await prisma.restaurant.upsert({
            where: { id: rest.id },
            update: {
              name: rest.name,
              cuisine: rest.cuisine,
              rating: rest.rating,
              time: rest.time,
              emoji: rest.emoji || '🍽️',
            },
            create: {
              id: rest.id,
              name: rest.name,
              cuisine: rest.cuisine,
              rating: rest.rating,
              time: rest.time,
              emoji: rest.emoji || '🍽️',
            },
          });
        }
        for (const item of fallback.menuItems) {
          await prisma.menuItem.upsert({
            where: { id: item.id },
            update: {
              name: item.name,
              cat: item.cat,
              restId: item.restId,
              rest: item.rest,
              price: item.price,
              rating: item.rating,
              image: item.image || '',
              emoji: item.emoji || '🍽️',
              veg: !!item.veg,
              popular: !!item.popular,
              source: item.source || 'fallback',
            },
            create: {
              id: item.id,
              name: item.name,
              cat: item.cat,
              restId: item.restId,
              rest: item.rest,
              price: item.price,
              rating: item.rating,
              image: item.image || '',
              emoji: item.emoji || '🍽️',
              veg: !!item.veg,
              popular: !!item.popular,
              source: item.source || 'fallback',
            },
          });
        }
      }
      const count = await prisma.menuItem.count();
      return { source: 'fallback', count };
    } catch (fallbackErr) {
      console.error('Fallback seeding also encountered an error:', fallbackErr.message);
      return { source: 'error', count: 0, error: fallbackErr.message };
    }
  }
}

module.exports = prisma;
module.exports.prisma = prisma;
module.exports.ensureMenuData = ensureMenuData;
