const express = require('express');
const { formatMenuItem, enrichImages, buildTracking, formatOrder } = require('../src/utils/format');

console.log('--- Testing formatters ---');
const dummyMenuItem = {
  id: 101,
  name: 'Butter Chicken',
  cat: 'Chicken',
  restId: 1,
  rest: 'Indian',
  price: '289.00',
  rating: 4.5,
  emoji: '🍗',
  veg: false,
  popular: true,
  source: 'themealdb',
};

const formattedItem = formatMenuItem(dummyMenuItem);
console.assert(typeof formattedItem.price === 'number', 'Price must be a number');
console.assert(formattedItem.price === 289, 'Price value must match');
console.assert(formattedItem.image.length > 0, 'Image override should be applied for Butter Chicken');
console.log('✔ formatMenuItem passed');

const tracking = buildTracking('confirmed');
console.assert(tracking.current === 'confirmed', 'Current tracking status must be confirmed');
console.assert(tracking.steps.length === 5, 'Tracking steps length must be 5');
console.assert(tracking.steps[0].completed === true, 'First step should be completed');
console.assert(tracking.steps[1].active === true, 'Second step should be active');
console.log('✔ buildTracking passed');

const dummyOrder = {
  id: 'ORD123456789',
  ownerKey: 'user:123',
  status: 'placed',
  subtotal: '289.00',
  deliveryFee: '29.00',
  tax: '14.00',
  total: '332.00',
  payment: 'cod',
  createdAt: new Date(),
  cancelledAt: null,
  items: [
    {
      menuItemId: 101,
      name: 'Butter Chicken',
      cat: 'Chicken',
      restId: 1,
      rest: 'Indian',
      price: '289.00',
      rating: 4.5,
      emoji: '🍗',
      veg: false,
      popular: true,
      source: 'themealdb',
      qty: 1,
      lineTotal: '289.00',
    },
  ],
  address: {
    name: 'Abhishek',
    phone: '9876543210',
    line1: '123 Main St',
    line2: '',
    city: 'Gorakhpur',
    pin: '273001',
    notes: '',
  },
};

const formattedOrder = formatOrder(dummyOrder);
console.assert(typeof formattedOrder.totals.total === 'number', 'Order total must be number');
console.assert(formattedOrder.items[0].id === 101, 'OrderItem id must be 101');
console.assert(formattedOrder.tracking.current === 'placed', 'Order tracking current status must be placed');
console.log('✔ formatOrder passed');

console.log('--- Testing routes export ---');
const authRoutes = require('../src/routes/auth');
const restaurantRoutes = require('../src/routes/restaurants');
const menuRoutes = require('../src/routes/menu');
const cartRoutes = require('../src/routes/cart');
const favoriteRoutes = require('../src/routes/favorites');
const orderRoutes = require('../src/routes/orders');

console.assert(typeof authRoutes === 'function', 'authRoutes must be Express router');
console.assert(typeof restaurantRoutes === 'function', 'restaurantRoutes must be Express router');
console.assert(typeof menuRoutes === 'function', 'menuRoutes must be Express router');
console.assert(typeof cartRoutes === 'function', 'cartRoutes must be Express router');
console.assert(typeof favoriteRoutes === 'function', 'favoriteRoutes must be Express router');
console.assert(typeof orderRoutes === 'function', 'orderRoutes must be Express router');
console.log('✔ All routes exported successfully');

console.log('ALL SANITY TESTS PASSED!');
