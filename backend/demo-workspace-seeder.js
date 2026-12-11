const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const CATEGORIES_FILE = path.join(__dirname, '..', 'database', 'categories.json');
const DEMO_DIR = path.join(__dirname, '..', 'database', 'demo');
const DEMO_FILE = path.join(DEMO_DIR, 'businesses.json');
const DEMO_DB_PATH = path.join(DEMO_DIR, 'kotamitra.db');

function generateDemoWorkspace() {
  fs.mkdirSync(DEMO_DIR, { recursive: true });
  const categoriesData = JSON.parse(fs.readFileSync(CATEGORIES_FILE, 'utf8'));
  const demoBusinesses = [];
  const catalogMap = {};
  const ordersList = [];
  const enquiriesList = [];
  const reviewsList = [];
  const subscriptionsList = [];

  const demoOwnerPhone = '9800001000';
  let phoneCounter = 9800001001;
  let idCounter = 1;

  const sampleCities = [
    { state: 'Rajasthan', city: 'Kota', areas: ['Talwandi', 'Vigyan Nagar', 'Jawahar Nagar', 'Mahaveer Nagar III', 'Kunhari', 'Dadabari', 'Gumanpura', 'Borkheda'] },
    { state: 'Delhi', city: 'New Delhi', areas: ['Connaught Place', 'Karol Bagh', 'Lajpat Nagar', 'Saket', 'Dwarka', 'Rohini', 'Pitampura'] },
    { state: 'Maharashtra', city: 'Mumbai', areas: ['Andheri', 'Bandra', 'Dadar', 'Juhu', 'Powai', 'Worli', 'Malad'] },
    { state: 'Karnataka', city: 'Bengaluru', areas: ['Koramangala', 'Indiranagar', 'Jayanagar', 'HSR Layout', 'Whitefield', 'Electronic City'] },
    { state: 'Uttar Pradesh', city: 'Lucknow', areas: ['Hazratganj', 'Gomti Nagar', 'Aliganj', 'Indira Nagar', 'Alambagh'] },
    { state: 'Rajasthan', city: 'Jaipur', areas: ['C-Scheme', 'Malviya Nagar', 'Vaishali Nagar', 'Mansarovar', 'Raja Park'] }
  ];

  const photoPlaceholders = [
    'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1582407947304-fd86f028f716?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=600&q=80',
    'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=600&q=80'
  ];

  let primaryBizId = null;

  for (const cat of categoriesData.categories) {
    const sub = cat.subcategories[0] || cat.name;
    const loc = sampleCities[idCounter % sampleCities.length];
    const area = loc.areas[idCounter % loc.areas.length];
    const bizId = crypto.randomUUID();
    if (!primaryBizId) primaryBizId = bizId;

    // Use demoOwnerPhone for the first business so the primary owner session immediately sees it as claimed!
    const bizPhone = (idCounter === 1) ? demoOwnerPhone : String(phoneCounter++);
    const photo = photoPlaceholders[idCounter % photoPlaceholders.length];

    const business = {
      id: bizId,
      name: `[DEMO] ${cat.name} Flagship (${loc.city})`,
      category: cat.name,
      categoryId: cat.id,
      parentCategory: cat.name,
      subcategory: sub,
      ownerName: `Demo Owner ${idCounter}`,
      phone: bizPhone,
      whatsapp: bizPhone,
      price: '₹299 onwards',
      photo: photo,
      products: [
        { name: `${cat.name} Signature Service`, price: 499 },
        { name: `${cat.name} Express Consultation`, price: 299 }
      ],
      state: loc.state,
      city: loc.city,
      area: area,
      address: `Shop #${idCounter * 10 + 2}, Commercial Plaza, ${area}, ${loc.city}`,
      description: `DEMO WORKSPACE: Fully featured ${cat.name} business listing with sample catalog, live orders, customer enquiries, and staff scheduling.`,
      status: 'approved',
      isVerified: true,
      isFeatured: (idCounter === 1),
      isDemo: true,
      ownerClaimed: true,
      ownerPhone: demoOwnerPhone,
      ownerVerifiedAt: new Date().toISOString(),
      rating: '4.8',
      reviewCount: '42',
      hours: '09:00 AM - 09:00 PM',
      createdAt: new Date().toISOString()
    };

    demoBusinesses.push(business);

    // Seed Catalog items with variants & SKUs
    catalogMap[bizId] = [
      {
        id: crypto.randomUUID(),
        businessId: bizId,
        name: `${cat.name} Pro Kit`,
        description: `Professional grade kit for ${cat.name}`,
        price: 1299,
        category: sub,
        inStock: true,
        stockQuantity: 50,
        trackStock: true,
        imageUrl: photo,
        type: 'goods',
        status: 'published',
        sku: `SKU-${cat.id.toUpperCase()}-01`,
        barcode: '8901234567890',
        hsnSac: '9988',
        taxPercent: 18,
        variants: [
          { id: crypto.randomUUID(), name: 'Standard Edition', sku: `SKU-${cat.id.toUpperCase()}-STD`, price: 1299, stockQuantity: 30 },
          { id: crypto.randomUUID(), name: 'Deluxe Edition', sku: `SKU-${cat.id.toUpperCase()}-DLX`, price: 1999, stockQuantity: 20 }
        ]
      },
      {
        id: crypto.randomUUID(),
        businessId: bizId,
        name: `${cat.name} Consultation Session`,
        description: `One-on-one expert session`,
        price: 500,
        category: sub,
        inStock: true,
        stockQuantity: 100,
        type: 'service',
        status: 'published',
        serviceConfig: { durationMinutes: 45, locationType: 'on_site', bookingEnabled: true }
      }
    ];

    // Seed sample enquiries
    enquiriesList.push({
      id: crypto.randomUUID(),
      businessId: bizId,
      customerName: 'Rahul Verma',
      customerPhone: '9811122233',
      message: `Hello, interested in booking ${cat.name} services for this weekend. Please confirm availability.`,
      status: 'new',
      createdAt: new Date().toISOString()
    });

    // Seed sample orders
    ordersList.push({
      id: crypto.randomUUID(),
      businessId: bizId,
      customerName: 'Priya Sharma',
      customerPhone: '9822233344',
      items: [
        { name: `${cat.name} Pro Kit`, quantity: 1, price: 1299 }
      ],
      totalAmount: 1299,
      deliveryAddress: `Flat 402, Royal Residency, ${area}, ${loc.city}`,
      status: 'pending',
      createdAt: new Date().toISOString()
    });

    idCounter++;
  }

  const workspaceData = {
    version: '2.1.0-demo-workspace',
    description: 'Isolated Multi-Category Zaroorat Demo Workspace',
    businesses: demoBusinesses,
    catalog: catalogMap,
    enquiries: enquiriesList,
    orders: ordersList,
    reviews: reviewsList,
    subscriptions: subscriptionsList
  };

  fs.writeFileSync(DEMO_FILE, JSON.stringify(workspaceData, null, 2), 'utf8');
  console.log(`Successfully generated demo workspace with ${demoBusinesses.length} businesses at ${DEMO_FILE}`);
}

if (require.main === module) {
  generateDemoWorkspace();
}

module.exports = { generateDemoWorkspace };
