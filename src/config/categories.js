// Business categories a tenant picks at sign-up (business_type), plus store types.
// Values not listed here still show up (as their raw value), nothing is hidden.
export const CATEGORIES = {
    grocery_kirana: ['Grocery & Kirana', '🛒'], fashion_clothing: ['Fashion & Clothing', '👗'],
    food_restaurant: ['Food & Restaurant', '🍔'], bakery_sweets: ['Bakery & Sweets', '🍰'],
    electronics_gadgets: ['Electronics & Gadgets', '📱'], beauty_cosmetics: ['Beauty & Cosmetics', '💄'],
    health_pharmacy: ['Health & Pharmacy', '💊'], home_furniture: ['Home & Furniture', '🏠'],
    jewellery: ['Jewellery', '💍'], books_stationery: ['Books & Stationery', '📚'],
    organic_natural: ['Organic & Natural', '🌿'], sports_fitness: ['Sports & Fitness', '🏋️'],
    toys_kids: ['Toys & Kids', '🧸'], gifts_handicrafts: ['Gifts & Handicrafts', '🎁'],
    pet_supplies: ['Pet Supplies', '🐾'], automotive: ['Automotive', '🚗'],
    services: ['Services', '🔧'], other: ['Other', '📦'],
    // older values that may exist on early accounts
    retail: ['Retail (old)', '🛍️'], fashion: ['Fashion (old)', '👗'], electronics: ['Electronics (old)', '📱'],
    grocery: ['Grocery (old)', '🛒'], food: ['Food (old)', '🍔'], pharmacy: ['Pharmacy (old)', '💊'],
    beauty: ['Beauty (old)', '💄'], sports: ['Sports (old)', '🏋️'], books: ['Books (old)', '📚'],
    furniture: ['Furniture (old)', '🏠'], jewelry: ['Jewelry (old)', '💍'], toys: ['Toys (old)', '🧸'],
    hardware: ['Hardware (old)', '🔨'], pet: ['Pet (old)', '🐾'], flowers: ['Flowers (old)', '💐'], art: ['Art (old)', '🎨'],
    tenant: ['Not chosen (old)', '❔'],
};
export const NOT_CHOSEN = '__none__';
export const categoryKey = (v) => (v && String(v).trim() ? String(v).trim() : NOT_CHOSEN);
export const categoryLabel = (k) => k === NOT_CHOSEN ? 'Not chosen' : (CATEGORIES[k]?.[0] || k);
export const categoryIcon = (k) => k === NOT_CHOSEN ? '❔' : (CATEGORIES[k]?.[1] || '📦');

export const STORE_TYPES = {
    product: ['Product store', '🛍️'],
    service: ['Service store', '🔧'],
    rental: ['Rent and sell store', '🔑'],
};
export const storeTypeKey = (v) => (v && STORE_TYPES[v] ? v : 'product');
