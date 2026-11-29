const IMAGE_OVERRIDES = {
  'Chicken Biryani': 'https://images.unsplash.com/photo-1631515243349-e0cb75fb8d3a?auto=format&fit=crop&w=900&q=80',
  'Butter Chicken': 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?auto=format&fit=crop&w=900&q=80',
  'Paneer Tikka': 'https://images.unsplash.com/photo-1615937691194-97dbd3f3f1a4?auto=format&fit=crop&w=900&q=80',
  'Vegetable Korma': 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=900&q=80',
  'Mango Kulfi': 'https://images.unsplash.com/photo-1574484284002-952d924569dd?auto=format&fit=crop&w=900&q=80',
  "General Tso's Chicken": 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=900&q=80',
  'Crème Brûlée': 'https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=80',
};

const TRACKING_STEPS = [
  { key: 'placed', label: 'Order placed', detail: 'We received your order and it is waiting for the kitchen.' },
  { key: 'confirmed', label: 'Kitchen confirmed', detail: 'The kitchen has accepted the order.' },
  { key: 'preparing', label: 'Preparing food', detail: 'Your food is being freshly prepared.' },
  { key: 'on-the-way', label: 'On the way', detail: 'A rider has picked up the order.' },
  { key: 'delivered', label: 'Delivered', detail: 'Enjoy your meal.' },
];

function formatMenuItem(item) {
  if (!item) return null;
  const override = IMAGE_OVERRIDES[item.name];
  const image = override || item.image || item.image_url || item.img || item.strMealThumb || '';

  return {
    id: item.id,
    name: item.name,
    cat: item.cat,
    restId: item.restId,
    rest: item.rest,
    price: Number(item.price),
    rating: item.rating !== null && item.rating !== undefined ? parseFloat(item.rating) : 4.0,
    image,
    emoji: item.emoji || '🍽️',
    veg: !!item.veg,
    popular: !!item.popular,
    source: item.source || 'themealdb',
  };
}

function enrichImages(items) {
  return items.map(formatMenuItem);
}

function buildTracking(status) {
  if (status === 'cancelled') {
    return {
      current: 'cancelled',
      steps: [{ key: 'cancelled', label: 'Cancelled', detail: 'This order was cancelled.', active: true, completed: true }],
    };
  }

  const startIndex = TRACKING_STEPS.findIndex((step) => step.key === status);
  const safeIndex = startIndex >= 0 ? startIndex : 0;
  return {
    current: status || 'placed',
    steps: TRACKING_STEPS.map((step, index) => ({
      ...step,
      active: index <= safeIndex,
      completed: index < safeIndex,
    })),
  };
}

function formatOrder(order) {
  if (!order) return null;
  const status = order.status || 'placed';

  const items = (order.items || []).map((i) => {
    const price = Number(i.price);
    const qty = i.qty || 1;
    const lineTotal = i.lineTotal ? Number(i.lineTotal) : price * qty;
    return {
      id: i.menuItemId || (typeof i.id === 'number' ? i.id : parseInt(i.id, 10) || i.id),
      name: i.name,
      cat: i.cat,
      restId: i.restId,
      rest: i.rest,
      price,
      rating: i.rating !== null && i.rating !== undefined ? parseFloat(i.rating) : 4.0,
      image: i.image || '',
      emoji: i.emoji || '🍽️',
      veg: !!i.veg,
      popular: !!i.popular,
      source: i.source || 'themealdb',
      qty,
      lineTotal,
    };
  });

  const totals = {
    subtotal: Number(order.subtotal),
    deliveryFee: Number(order.deliveryFee),
    tax: Number(order.tax),
    total: Number(order.total),
  };

  const address = order.address
    ? {
        name: order.address.name,
        phone: order.address.phone,
        line1: order.address.line1,
        line2: order.address.line2 || '',
        city: order.address.city,
        pin: order.address.pin,
        notes: order.address.notes || '',
      }
    : null;

  return {
    id: order.id,
    ownerKey: order.ownerKey,
    items,
    totals,
    address,
    payment: order.payment,
    status,
    tracking: buildTracking(status),
    createdAt: order.createdAt instanceof Date ? order.createdAt.toISOString() : order.createdAt,
    cancelledAt: order.cancelledAt instanceof Date ? order.cancelledAt.toISOString() : order.cancelledAt || null,
  };
}

module.exports = {
  formatMenuItem,
  enrichImages,
  buildTracking,
  formatOrder,
  IMAGE_OVERRIDES,
  TRACKING_STEPS,
};
