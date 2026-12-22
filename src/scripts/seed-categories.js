// Adds the starting waste categories. Existing ones are never overwritten.
// Prices (BDT per kg) are sample values.
require("dotenv").config({ quiet: true });
const { client, categories, areas, centers } = require("../db");

// Sample recycling centers.
const recyclingCenters = ["Dhaka North Recycling Center", "Dhaka South Recycling Center", "Uttara E-Waste Point"];

// Starting service areas. The admin can change which are active.
const serviceAreas = ["Dhanmondi", "Gulshan", "Banani", "Mirpur", "Uttara", "Mohammadpur", "Motijheel", "Bashundhara"];

const starters = [
  {
    "slug": "organic",
    "name": "Organic",
    "points": 2,
    "pricePerKg": 5,
    "description": "Food scraps and garden waste that can be composted.",
    "examples": [
      "Fruit and vegetable peels",
      "Leftover food",
      "Leaves and grass"
    ],
    "tip": "Drain liquids and keep plastic out.",
    "image": "/images/categories/organic.svg",
    "active": true,
    "order": 0
  },
  {
    "slug": "plastic",
    "name": "Plastic",
    "points": 10,
    "pricePerKg": 8,
    "description": "Bottles, containers and clean packaging.",
    "examples": [
      "PET bottles",
      "Food containers",
      "Detergent bottles"
    ],
    "tip": "Rinse and flatten before pickup.",
    "image": "/images/categories/plastic.svg",
    "active": true,
    "order": 1
  },
  {
    "slug": "paper",
    "name": "Paper & Cardboard",
    "points": 6,
    "pricePerKg": 6,
    "description": "Newspapers, office paper and boxes.",
    "examples": [
      "Newspapers and magazines",
      "Office paper",
      "Cardboard boxes"
    ],
    "tip": "Keep it dry and free of grease.",
    "image": "/images/categories/paper.svg",
    "active": true,
    "order": 2
  },
  {
    "slug": "glass",
    "name": "Glass",
    "points": 5,
    "pricePerKg": 7,
    "description": "Jars and bottles of any colour.",
    "examples": [
      "Drink bottles",
      "Food jars",
      "Cosmetic jars"
    ],
    "tip": "Wrap broken pieces and label them.",
    "image": "/images/categories/glass.svg",
    "active": true,
    "order": 3
  },
  {
    "slug": "metal",
    "name": "Metal",
    "points": 12,
    "pricePerKg": 7,
    "description": "Cans, foil and small scrap metal.",
    "examples": [
      "Drink cans",
      "Food tins",
      "Small metal parts"
    ],
    "tip": "Empty and rinse cans.",
    "image": "/images/categories/metal.svg",
    "active": true,
    "order": 4
  },
  {
    "slug": "e-waste",
    "name": "E-Waste",
    "points": 20,
    "pricePerKg": 20,
    "description": "Old electronics, cables and appliances.",
    "examples": [
      "Phones and laptops",
      "Chargers and cables",
      "Small appliances"
    ],
    "tip": "Erase personal data first.",
    "image": "/images/categories/e-waste.svg",
    "active": true,
    "order": 5
  },
  {
    "slug": "hazardous",
    "name": "Hazardous",
    "points": 0,
    "pricePerKg": 35,
    "description": "Batteries, chemicals and other risky items.",
    "examples": [
      "Batteries",
      "Paint and solvents",
      "Expired medicine"
    ],
    "tip": "Keep sealed and never mix with other waste.",
    "image": "/images/categories/hazardous.svg",
    "active": true,
    "order": 6
  }
];

(async () => {
  await categories.createIndex({ slug: 1 }, { unique: true });
  for (const doc of starters) {
    await categories.updateOne({ slug: doc.slug }, { $setOnInsert: doc }, { upsert: true });
  }
  console.log(`Categories in database: ${await categories.countDocuments()}`);
  for (const name of serviceAreas) {
    await areas.updateOne({ name }, { $setOnInsert: { name, active: true } }, { upsert: true });
    await areas.updateOne({ name, city: { $exists: false } }, { $set: { city: "Dhaka", description: "" } });
  }
  console.log(`Service areas in database: ${await areas.countDocuments()}`);
  for (const name of recyclingCenters) {
    await centers.updateOne({ name }, { $setOnInsert: { name, active: true } }, { upsert: true });
  }
  console.log(`Recycling centers in database: ${await centers.countDocuments()}`);
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => client.close());
