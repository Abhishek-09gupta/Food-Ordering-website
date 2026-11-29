const { PrismaClient } = require('@prisma/client');
const fallback = require('../src/fallbackSeed');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding initial categories, restaurants, and menu items...');

  // 1. Seed Categories
  for (const cat of fallback.categories) {
    await prisma.category.upsert({
      where: { id: cat.id },
      update: {
        name: cat.name,
        icon: cat.icon || '🍽️',
      },
      create: {
        id: cat.id,
        name: cat.name,
        icon: cat.icon || '🍽️',
      },
    });
  }
  console.log(`Seeded ${fallback.categories.length} categories.`);

  // 2. Seed Restaurants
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
  console.log(`Seeded ${fallback.restaurants.length} restaurants.`);

  // 3. Seed Fallback Menu Items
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
  console.log(`Seeded ${fallback.menuItems.length} menu items.`);

  // 4. Seed SyncMeta
  await prisma.syncMeta.upsert({
    where: { key: 'lastSync' },
    update: { value: new Date().toISOString() },
    create: { key: 'lastSync', value: new Date().toISOString() },
  });

  console.log('Database seeding completed successfully.');
}

main()
  .catch((err) => {
    console.error('Seeding failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
