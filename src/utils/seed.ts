import {
  closeDB,
  connectDB,
  env,
  getCategoriesCollection,
  getListingsCollection,
  getNotificationsCollection,
  getOrdersCollection,
  getPaymentsCollection,
  getReviewsCollection,
  getSellerApplicationsCollection,
  getUsersCollection,
} from "../config";
import { getAuth } from "../lib/auth";
import type {
  ListingCondition,
  ListingStatus,
} from "../modules/listings/listings.interface";
import type { SellerStatus, UserRole } from "../modules/users/users.interface";

interface SeedUserConfig {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  sellerStatus: SellerStatus | null;
  phone?: string;
  address?: string;
  businessName?: string;
  businessDescription?: string;
}

interface SeedListingSpec {
  title: string;
  description: string;
  categoryName: string;
  price: number;
  condition: ListingCondition;
  location: string;
  images: [string, string, string];
  status: ListingStatus;
  isFeatured: boolean;
  views: number;
  daysAgo: number;
  sellerIndex: 0 | 1 | 2;
}

const initialCategories = [
  {
    name: "Electronics",
    description:
      "Pre-owned smartphones, laptops, cameras, audio gear, and accessories.",
    image:
      "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80",
    isActive: true,
  },
  {
    name: "Furniture",
    description:
      "Quality second-hand sofas, desks, chairs, beds, and home decor.",
    image:
      "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Vehicles",
    description:
      "Verified used bikes, scooters, cars, and automotive accessories.",
    image:
      "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Books",
    description:
      "Academic textbooks, novels, comics, and collectible editions.",
    image:
      "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80",
    isActive: true,
  },
  {
    name: "Fashion",
    description:
      "Gently used clothing, footwear, watches, bags, and accessories.",
    image:
      "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80",
    isActive: true,
  },
  {
    name: "Home Appliances",
    description:
      "Tested refrigerators, microwaves, fans, blenders, and kitchen gear.",
    image:
      "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80",
    isActive: true,
  },
];

const seedUsers: SeedUserConfig[] = [
  {
    name: env.SEED_ADMIN_NAME,
    email: env.SEED_ADMIN_EMAIL.toLowerCase(),
    password: env.SEED_ADMIN_PASSWORD,
    role: "admin",
    sellerStatus: null,
    phone: "+8801700000001",
    address: "Dhaka, Bangladesh",
  },
  {
    name: "Sample Approved Seller",
    email: env.SEED_SELLER_EMAIL.toLowerCase(),
    password: env.SEED_SELLER_PASSWORD,
    role: "seller",
    sellerStatus: "approved",
    phone: "+8801700000002",
    address: "Dhanmondi, Dhaka",
    businessName: "Dhaka Pre-Owned Hub",
    businessDescription:
      "Trusted community seller offering verified electronics and home essentials.",
  },
  {
    name: "Tanvir Rahman",
    email: "seller2@bechedaw.com",
    password: "SellerPassword123!",
    role: "seller",
    sellerStatus: "approved",
    phone: "+8801700000004",
    address: "GEC Circle, Chattogram",
    businessName: "Chattogram Tech & Gear",
    businessDescription:
      "Quality pre-owned laptops, smartphones, cameras, and commuter bikes in Chattogram.",
  },
  {
    name: "Nusrat Jahan",
    email: "seller3@bechedaw.com",
    password: "SellerPassword123!",
    role: "seller",
    sellerStatus: "approved",
    phone: "+8801700000005",
    address: "Zindabazar, Sylhet",
    businessName: "Sylhet Home & Lifestyle",
    businessDescription:
      "Curated furniture, home appliances, books, and fashion pieces in great condition.",
  },
  {
    name: "Sample Buyer",
    email: env.SEED_BUYER_EMAIL.toLowerCase(),
    password: env.SEED_BUYER_PASSWORD,
    role: "user",
    sellerStatus: null,
    phone: "+8801700000003",
    address: "Banani, Dhaka",
  },
];

const IMG_ELECTRONICS = [
  "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800&q=80",
  "https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=800&q=80",
  "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&q=80",
] as const;

const IMG_CAMERA = [
  "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?w=800&q=80",
  "https://images.unsplash.com/photo-1502920917128-1aa500764cbd?w=800&q=80",
  "https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?w=800&q=80",
] as const;

const IMG_FURNITURE = [
  "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80",
  "https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=800&q=80",
  "https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?w=800&q=80",
] as const;

const IMG_VEHICLES = [
  "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=80",
  "https://images.unsplash.com/photo-1485965120184-e220f721d03e?w=800&q=80",
  "https://images.unsplash.com/photo-1532298229144-0ec0c57515c7?w=800&q=80",
] as const;

const IMG_BOOKS = [
  "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80",
  "https://images.unsplash.com/photo-1524995997946-a1c2e315a42f?w=800&q=80",
  "https://images.unsplash.com/photo-1495446815901-a7297e633e8d?w=800&q=80",
] as const;

const IMG_FASHION = [
  "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80",
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=800&q=80",
  "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=800&q=80",
] as const;

const IMG_APPLIANCES = [
  "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80",
  "https://images.unsplash.com/photo-1584568694244-14fbdf83bd30?w=800&q=80",
  "https://images.unsplash.com/photo-1574269909862-7e1d70bb8078?w=800&q=80",
] as const;

// 30 approved listings (5 per category, 8 featured) + 3 pending + 2 rejected
const seedListings: SeedListingSpec[] = [
  // Electronics (5)
  {
    title: "iPhone 13 128GB Midnight (Factory Unlocked)",
    description:
      "Well-maintained iPhone 13 with 89% battery health, original box, and Type-C cable. No scratches or repairs.",
    categoryName: "Electronics",
    price: 48500,
    condition: "like-new",
    location: "Dhanmondi, Dhaka",
    images: [...IMG_ELECTRONICS],
    status: "approved",
    isFeatured: true,
    views: 642,
    daysAgo: 4,
    sellerIndex: 0,
  },
  {
    title: "MacBook Air M1 8GB/256GB Space Gray",
    description:
      "Lightly used MacBook Air M1 with 93% battery health and original 30W charger. Ideal for coding and design.",
    categoryName: "Electronics",
    price: 74000,
    condition: "like-new",
    location: "GEC Circle, Chattogram",
    images: [IMG_ELECTRONICS[1], IMG_ELECTRONICS[0], IMG_ELECTRONICS[2]],
    status: "approved",
    isFeatured: true,
    views: 785,
    daysAgo: 9,
    sellerIndex: 1,
  },
  {
    title: "Sony WH-1000XM4 Wireless Noise Cancelling Headphones",
    description:
      "Clean Sony XM4 headphones with carrying case and flight adapter. Crisp ANC and 28+ hours battery life.",
    categoryName: "Electronics",
    price: 18500,
    condition: "used",
    location: "Banani, Dhaka",
    images: [IMG_ELECTRONICS[2], IMG_ELECTRONICS[0], IMG_ELECTRONICS[1]],
    status: "approved",
    isFeatured: false,
    views: 312,
    daysAgo: 18,
    sellerIndex: 0,
  },
  {
    title: "Canon EOS M50 Mark II Mirrorless Camera Kit",
    description:
      "Includes 15-45mm kit lens, two batteries, 64GB SD card, and camera bag. Low shutter count.",
    categoryName: "Electronics",
    price: 54000,
    condition: "refurbished",
    location: "Zindabazar, Sylhet",
    images: [...IMG_CAMERA],
    status: "approved",
    isFeatured: true,
    views: 498,
    daysAgo: 25,
    sellerIndex: 1,
  },
  {
    title: "Samsung Galaxy A54 5G 8/128GB",
    description:
      "Used for 7 months with tempered glass and Spigen cover since day one. Super AMOLED display, 120Hz.",
    categoryName: "Electronics",
    price: 26500,
    condition: "used",
    location: "Shaheb Bazar, Rajshahi",
    images: [...IMG_ELECTRONICS],
    status: "approved",
    isFeatured: false,
    views: 215,
    daysAgo: 38,
    sellerIndex: 0,
  },

  // Furniture (5)
  {
    title: "3-Seater Minimalist Fabric Sofa (Teal Grey)",
    description:
      "Comfortable 3-seater living room sofa with solid mahogany legs and washable cushion covers.",
    categoryName: "Furniture",
    price: 24000,
    condition: "like-new",
    location: "Uttara, Dhaka",
    images: [...IMG_FURNITURE],
    status: "approved",
    isFeatured: true,
    views: 410,
    daysAgo: 6,
    sellerIndex: 2,
  },
  {
    title: "Ergonomic Mesh Study & Office Chair",
    description:
      "Adjustable lumbar support, breathable mesh back, and smooth hydraulic lift. Great for WFH setups.",
    categoryName: "Furniture",
    price: 7800,
    condition: "used",
    location: "Mirpur 10, Dhaka",
    images: [IMG_FURNITURE[1], IMG_FURNITURE[0], IMG_FURNITURE[2]],
    status: "approved",
    isFeatured: false,
    views: 274,
    daysAgo: 14,
    sellerIndex: 0,
  },
  {
    title: "Solid Segun Wood Computer Desk (4ft x 2ft)",
    description:
      "Sturdy handcrafted segun wood study desk with two side drawers and cable grommet.",
    categoryName: "Furniture",
    price: 12500,
    condition: "refurbished",
    location: "Shib Bari, Khulna",
    images: [IMG_FURNITURE[2], IMG_FURNITURE[1], IMG_FURNITURE[0]],
    status: "approved",
    isFeatured: false,
    views: 189,
    daysAgo: 27,
    sellerIndex: 2,
  },
  {
    title: "Queen Size Wooden Bed Frame with Storage",
    description:
      "Clean queen-size bed frame with under-bed storage boxes. Disassembly available for easy pickup.",
    categoryName: "Furniture",
    price: 29500,
    condition: "used",
    location: "Zindabazar, Sylhet",
    images: [...IMG_FURNITURE],
    status: "approved",
    isFeatured: false,
    views: 155,
    daysAgo: 44,
    sellerIndex: 2,
  },
  {
    title: "5-Tier Bookshelf & Display Rack",
    description:
      "Modern engineered-wood bookshelf in matte walnut finish. Fits up to 120 hardcover books.",
    categoryName: "Furniture",
    price: 5400,
    condition: "new",
    location: "Agrabad, Chattogram",
    images: [IMG_FURNITURE[1], IMG_FURNITURE[2], IMG_FURNITURE[0]],
    status: "approved",
    isFeatured: false,
    views: 98,
    daysAgo: 52,
    sellerIndex: 2,
  },

  // Vehicles (5)
  {
    title: "Yamaha FZ-S V3 FI (2022, Dhaka Metro)",
    description:
      "Single-hand driven, 14,200 km on odo, smart card and updated tax token ready for name transfer.",
    categoryName: "Vehicles",
    price: 188000,
    condition: "used",
    location: "Mohammadpur, Dhaka",
    images: [...IMG_VEHICLES],
    status: "approved",
    isFeatured: true,
    views: 740,
    daysAgo: 5,
    sellerIndex: 1,
  },
  {
    title: "Phoenix Tornado 26-Inch Alloy MTB Bicycle",
    description:
      "21-speed Shimano gears, front suspension, and dual disc brakes. Recently serviced with new brake pads.",
    categoryName: "Vehicles",
    price: 13500,
    condition: "like-new",
    location: "Padma Residential, Rajshahi",
    images: [IMG_VEHICLES[1], IMG_VEHICLES[2], IMG_VEHICLES[0]],
    status: "approved",
    isFeatured: false,
    views: 330,
    daysAgo: 15,
    sellerIndex: 1,
  },
  {
    title: "Duranta Alloy Commuter Road Cycle",
    description:
      "Lightweight commuter bicycle suitable for university campuses and daily rides. Includes lock and bell.",
    categoryName: "Vehicles",
    price: 9200,
    condition: "used",
    location: "Sonadanga, Khulna",
    images: [IMG_VEHICLES[2], IMG_VEHICLES[1], IMG_VEHICLES[0]],
    status: "approved",
    isFeatured: false,
    views: 164,
    daysAgo: 31,
    sellerIndex: 0,
  },
  {
    title: "Suzuki Gixxer 155cc (2021, Chattogram)",
    description:
      "Well-kept commuter bike, mileage 42 km/l, fresh engine oil and Michelin rear tire.",
    categoryName: "Vehicles",
    price: 145000,
    condition: "used",
    location: "Nasirabad, Chattogram",
    images: [...IMG_VEHICLES],
    status: "approved",
    isFeatured: true,
    views: 520,
    daysAgo: 41,
    sellerIndex: 1,
  },
  {
    title: "MT Thunder Full-Face DOT Certified Helmet",
    description:
      "Size L, anti-scratch visor, removable washable padding. Used only for 2 months.",
    categoryName: "Vehicles",
    price: 5800,
    condition: "like-new",
    location: "Amberkhana, Sylhet",
    images: [IMG_VEHICLES[0], IMG_VEHICLES[2], IMG_VEHICLES[1]],
    status: "approved",
    isFeatured: false,
    views: 128,
    daysAgo: 55,
    sellerIndex: 1,
  },

  // Books (5)
  {
    title: "Introduction to Algorithms (CLRS 4th Ed, Hardcover)",
    description:
      "Clean pages with zero pen markings. Essential reference for CSE undergraduates and interview prep.",
    categoryName: "Books",
    price: 1450,
    condition: "like-new",
    location: "Nilkhet, Dhaka",
    images: [...IMG_BOOKS],
    status: "approved",
    isFeatured: false,
    views: 390,
    daysAgo: 7,
    sellerIndex: 2,
  },
  {
    title: "Humayun Ahmed Classic Novel Collection (6 Books)",
    description:
      "Bundle of 6 beloved Bangla paperbacks including Himu & Misir Ali classics in tidy condition.",
    categoryName: "Books",
    price: 950,
    condition: "used",
    location: "Kazla, Rajshahi",
    images: [IMG_BOOKS[1], IMG_BOOKS[0], IMG_BOOKS[2]],
    status: "approved",
    isFeatured: true,
    views: 455,
    daysAgo: 19,
    sellerIndex: 2,
  },
  {
    title: "Designing Data-Intensive Applications (Martin Kleppmann)",
    description:
      "Original print edition, gently read once. Must-read for backend engineers and system design prep.",
    categoryName: "Books",
    price: 1650,
    condition: "like-new",
    location: "Bashundhara R/A, Dhaka",
    images: [IMG_BOOKS[2], IMG_BOOKS[1], IMG_BOOKS[0]],
    status: "approved",
    isFeatured: false,
    views: 280,
    daysAgo: 29,
    sellerIndex: 0,
  },
  {
    title: "IELTS Cambridge Academic 15–18 Practice Bundle",
    description:
      "Complete 4-book practice set with unused answer sheets for Academic IELTS preparation.",
    categoryName: "Books",
    price: 750,
    condition: "new",
    location: "Zindabazar, Sylhet",
    images: [...IMG_BOOKS],
    status: "approved",
    isFeatured: false,
    views: 195,
    daysAgo: 42,
    sellerIndex: 2,
  },
  {
    title: "Clean Code + The Pragmatic Programmer Duo",
    description:
      "Two timeless software engineering books bundled together at an affordable student price.",
    categoryName: "Books",
    price: 1300,
    condition: "used",
    location: "Chawkbazar, Chattogram",
    images: [IMG_BOOKS[1], IMG_BOOKS[2], IMG_BOOKS[0]],
    status: "approved",
    isFeatured: false,
    views: 224,
    daysAgo: 56,
    sellerIndex: 1,
  },

  // Fashion (5)
  {
    title: "Seiko 5 Automatic Stainless Steel Watch",
    description:
      "Authentic Seiko 5 mechanical watch keeping accurate time, minor hairline desk marks on clasp.",
    categoryName: "Fashion",
    price: 11500,
    condition: "used",
    location: "Gulshan 1, Dhaka",
    images: [IMG_FASHION[1], IMG_FASHION[0], IMG_FASHION[2]],
    status: "approved",
    isFeatured: true,
    views: 512,
    daysAgo: 8,
    sellerIndex: 0,
  },
  {
    title: "Nike Air Zoom Running Sneakers (EU 42)",
    description:
      "Worn indoors at the gym only 4–5 times. Clean soles, breathable upper, original box included.",
    categoryName: "Fashion",
    price: 6200,
    condition: "like-new",
    location: "Halishahar, Chattogram",
    images: [IMG_FASHION[2], IMG_FASHION[1], IMG_FASHION[0]],
    status: "approved",
    isFeatured: false,
    views: 345,
    daysAgo: 21,
    sellerIndex: 1,
  },
  {
    title: "Handcrafted Leather Messenger Laptop Bag",
    description:
      "Full-grain tan leather messenger bag fitting up to 15.6-inch laptops with brass buckles.",
    categoryName: "Fashion",
    price: 3400,
    condition: "new",
    location: "Uposhohor, Rajshahi",
    images: [...IMG_FASHION],
    status: "approved",
    isFeatured: false,
    views: 178,
    daysAgo: 33,
    sellerIndex: 2,
  },
  {
    title: "Winter Wool Overcoat (Medium, Charcoal)",
    description:
      "Dry-cleaned charcoal winter coat, warm inner lining, ideal for chilly evenings.",
    categoryName: "Fashion",
    price: 2900,
    condition: "used",
    location: "Amberkhana, Sylhet",
    images: [IMG_FASHION[0], IMG_FASHION[2], IMG_FASHION[1]],
    status: "approved",
    isFeatured: false,
    views: 142,
    daysAgo: 47,
    sellerIndex: 2,
  },
  {
    title: "Casio G-Shock GA-2100 CasiOak (Black)",
    description:
      "Shock-resistant 200m water-resistant G-Shock in great working condition with tin case.",
    categoryName: "Fashion",
    price: 8900,
    condition: "like-new",
    location: "Khalishpur, Khulna",
    images: [IMG_FASHION[1], IMG_FASHION[2], IMG_FASHION[0]],
    status: "approved",
    isFeatured: false,
    views: 267,
    daysAgo: 58,
    sellerIndex: 0,
  },

  // Home Appliances (5)
  {
    title: "Walton 250L Frost-Free Inverter Refrigerator",
    description:
      "Energy-saving inverter fridge, 2 years old, spotless interior shelves and fast cooling.",
    categoryName: "Home Appliances",
    price: 25500,
    condition: "used",
    location: "Mirpur 12, Dhaka",
    images: [...IMG_APPLIANCES],
    status: "approved",
    isFeatured: false,
    views: 376,
    daysAgo: 11,
    sellerIndex: 0,
  },
  {
    title: "Miyako 25L Convection Microwave Oven",
    description:
      "Tested and spotless microwave with grill and baking modes. Great for quick family meals.",
    categoryName: "Home Appliances",
    price: 8200,
    condition: "refurbished",
    location: "Zindabazar, Sylhet",
    images: [IMG_APPLIANCES[1], IMG_APPLIANCES[0], IMG_APPLIANCES[2]],
    status: "approved",
    isFeatured: false,
    views: 205,
    daysAgo: 23,
    sellerIndex: 2,
  },
  {
    title: "Philips Viva Air Fryer 4.1L",
    description:
      "Barely used healthy air fryer with digital timer and non-stick removable basket.",
    categoryName: "Home Appliances",
    price: 9400,
    condition: "like-new",
    location: "Khulshi, Chattogram",
    images: [IMG_APPLIANCES[2], IMG_APPLIANCES[1], IMG_APPLIANCES[0]],
    status: "approved",
    isFeatured: false,
    views: 318,
    daysAgo: 35,
    sellerIndex: 1,
  },
  {
    title: "LG 7kg Front-Load Washing Machine",
    description:
      "Direct-drive quiet motor, multiple wash programs, well-maintained and leak-free.",
    categoryName: "Home Appliances",
    price: 31000,
    condition: "used",
    location: "Dhanmondi, Dhaka",
    images: [...IMG_APPLIANCES],
    status: "approved",
    isFeatured: false,
    views: 244,
    daysAgo: 49,
    sellerIndex: 0,
  },
  {
    title: "Singer 16-Inch Rechargeable Table Fan",
    description:
      "Backup battery lasts up to 5 hours on medium speed during power outages. Includes LED light.",
    categoryName: "Home Appliances",
    price: 3600,
    condition: "new",
    location: "Boyra, Khulna",
    images: [IMG_APPLIANCES[1], IMG_APPLIANCES[2], IMG_APPLIANCES[0]],
    status: "approved",
    isFeatured: false,
    views: 112,
    daysAgo: 59,
    sellerIndex: 2,
  },

  // 3 Pending Listings (for Admin Moderation demo)
  {
    title: "iPad Air 5th Gen M1 64GB Wi-Fi (Pending Review)",
    description:
      "Clean iPad Air M1 with magnetic folio case and USB-C charger. Awaiting admin moderation approval.",
    categoryName: "Electronics",
    price: 49000,
    condition: "like-new",
    location: "Banani, Dhaka",
    images: [...IMG_ELECTRONICS],
    status: "pending",
    isFeatured: false,
    views: 24,
    daysAgo: 2,
    sellerIndex: 0,
  },
  {
    title: "Solid Oak Dining Table with 4 Chairs (Pending Review)",
    description:
      "4-person compact dining set suitable for apartment dining areas. Clean finish and sturdy joints.",
    categoryName: "Furniture",
    price: 21500,
    condition: "used",
    location: "GEC Circle, Chattogram",
    images: [...IMG_FURNITURE],
    status: "pending",
    isFeatured: false,
    views: 31,
    daysAgo: 1,
    sellerIndex: 1,
  },
  {
    title: "Kindle Paperwhite 11th Gen 8GB (Pending Review)",
    description:
      "Waterproof e-reader with warm adjustable light and Weeks-long battery life.",
    categoryName: "Books",
    price: 12800,
    condition: "like-new",
    location: "Zindabazar, Sylhet",
    images: [...IMG_BOOKS],
    status: "pending",
    isFeatured: false,
    views: 21,
    daysAgo: 1,
    sellerIndex: 2,
  },

  // 2 Rejected Listings (for Admin Moderation demo)
  {
    title: "Unverified Bulk Mystery Gadget Box (Rejected Demo)",
    description:
      "Assorted unbranded electronics bundle rejected due to missing item details and unverified specs.",
    categoryName: "Electronics",
    price: 4500,
    condition: "used",
    location: "Mirpur, Dhaka",
    images: [...IMG_ELECTRONICS],
    status: "rejected",
    isFeatured: false,
    views: 22,
    daysAgo: 12,
    sellerIndex: 0,
  },
  {
    title: "Damaged Scooter Parts Lot Without Photos (Rejected Demo)",
    description:
      "Incomplete spare parts listing rejected during moderation for unclear condition description.",
    categoryName: "Vehicles",
    price: 3200,
    condition: "used",
    location: "Rajshahi",
    images: [...IMG_VEHICLES],
    status: "rejected",
    isFeatured: false,
    views: 20,
    daysAgo: 16,
    sellerIndex: 1,
  },
];

// 6 listing titles from the 30 approved items above to seed delivered+paid orders & mark sold
const SOLD_ORDER_LISTING_TITLES = [
  "Samsung Galaxy A54 5G 8/128GB",
  "Ergonomic Mesh Study & Office Chair",
  "Duranta Alloy Commuter Road Cycle",
  "Clean Code + The Pragmatic Programmer Duo",
  "Nike Air Zoom Running Sneakers (EU 42)",
  "Miyako 25L Convection Microwave Oven",
];

const SEED_REVIEW_COMMENTS = [
  {
    rating: 5,
    comment:
      "Phone arrived exactly as described with original box and zero scratches. Super smooth Stripe checkout and fast delivery!",
  },
  {
    rating: 5,
    comment:
      "The ergonomic chair is super comfortable for long study sessions. Seller packed it carefully and shipped on time.",
  },
  {
    rating: 4,
    comment:
      "Great commuter bicycle for the price. Brakes and gears work smoothly right out of the box.",
  },
  {
    rating: 5,
    comment:
      "Both programming books look almost brand new with clean pages. Best deal I found online in Bangladesh.",
  },
  {
    rating: 5,
    comment:
      "Authentic Nike sneakers in spotless condition. Really appreciate the verified seller system on Bechedaw.com!",
  },
];

const upsertSeedUser = async (config: SeedUserConfig): Promise<string> => {
  const users = getUsersCollection();
  const auth = getAuth();

  let existing = await users.findOne({ email: config.email });

  if (!existing) {
    await auth.api.signUpEmail({
      body: {
        name: config.name,
        email: config.email,
        password: config.password,
        role: config.role === "seller" ? "seller" : "user",
        phone: config.phone,
        address: config.address,
        businessName: config.businessName,
        businessDescription: config.businessDescription,
      },
    });
    existing = await users.findOne({ email: config.email });
    console.log(`[seed] Created user account: ${config.email}`);
  } else {
    console.log(`[seed] User already exists: ${config.email}`);
  }

  if (!existing?._id) {
    throw new Error(`Failed to resolve user ID for ${config.email}`);
  }

  await users.updateOne(
    { email: config.email },
    {
      $set: {
        role: config.role,
        sellerStatus: config.sellerStatus,
        isBanned: false,
        ...(config.phone ? { phone: config.phone } : {}),
        ...(config.address ? { address: config.address } : {}),
        ...(config.businessName ? { businessName: config.businessName } : {}),
        ...(config.businessDescription
          ? { businessDescription: config.businessDescription }
          : {}),
        updatedAt: new Date(),
      },
    }
  );

  return String(existing._id);
};

const upsertSeedCategories = async (): Promise<Map<string, string>> => {
  const categories = getCategoriesCollection();
  const categoryIdByName = new Map<string, string>();

  for (const category of initialCategories) {
    const doc = await categories.findOneAndUpdate(
      { name: category.name },
      {
        $set: {
          description: category.description,
          image: category.image,
          isActive: category.isActive,
        },
        $setOnInsert: {
          name: category.name,
          createdAt: new Date(),
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (doc?._id) {
      categoryIdByName.set(category.name, String(doc._id));
    }
  }

  console.log(`[seed] Categories ensured: ${categoryIdByName.size}`);
  return categoryIdByName;
};

const upsertSeedListings = async (
  sellerIds: string[],
  categoryIdByName: Map<string, string>
): Promise<Map<string, { id: string; sellerId: string; price: number }>> => {
  const listings = getListingsCollection();
  const listingByTitle = new Map<
    string,
    { id: string; sellerId: string; price: number }
  >();
  const now = Date.now();

  for (const spec of seedListings) {
    const sellerId = sellerIds[spec.sellerIndex] || sellerIds[0];
    const categoryId = categoryIdByName.get(spec.categoryName);
    if (!categoryId) {
      throw new Error(`Missing categoryId for "${spec.categoryName}"`);
    }

    const createdAt = new Date(now - spec.daysAgo * 24 * 60 * 60 * 1000);
    const isSoldSeed = SOLD_ORDER_LISTING_TITLES.includes(spec.title);
    const targetStatus: ListingStatus = isSoldSeed ? "sold" : spec.status;

    const doc = await listings.findOneAndUpdate(
      { title: spec.title, sellerId },
      {
        $set: {
          description: spec.description,
          images: [...spec.images],
          price: spec.price,
          categoryId,
          condition: spec.condition,
          location: spec.location,
          status: targetStatus,
          isFeatured: spec.isFeatured,
          isDeleted: false,
          deletedAt: null,
          updatedAt: new Date(),
        },
        $setOnInsert: {
          title: spec.title,
          sellerId,
          views: spec.views,
          createdAt,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (doc?._id) {
      listingByTitle.set(spec.title, {
        id: String(doc._id),
        sellerId: String(doc.sellerId),
        price: doc.price,
      });
    }
  }

  console.log(`[seed] Listings ensured: ${listingByTitle.size}`);
  return listingByTitle;
};

const upsertSeedOrdersPaymentsReviews = async (
  buyerId: string,
  listingByTitle: Map<string, { id: string; sellerId: string; price: number }>
): Promise<void> => {
  const orders = getOrdersCollection();
  const payments = getPaymentsCollection();
  const reviews = getReviewsCollection();
  const now = Date.now();

  for (let idx = 0; idx < SOLD_ORDER_LISTING_TITLES.length; idx += 1) {
    const title = SOLD_ORDER_LISTING_TITLES[idx];
    const listing = listingByTitle.get(title);
    if (!listing) continue;

    // Spread delivered orders across the last ~45 days so monthly trends look rich
    const orderCreatedAt = new Date(now - (idx * 8 + 3) * 24 * 60 * 60 * 1000);

    const orderDoc = await orders.findOneAndUpdate(
      { buyerId, listingId: listing.id },
      {
        $set: {
          sellerId: listing.sellerId,
          amount: listing.price,
          status: "delivered",
          paymentStatus: "paid",
          shippingAddress: "House 24, Road 11, Banani, Dhaka 1213",
          updatedAt: new Date(),
        },
        $setOnInsert: {
          buyerId,
          listingId: listing.id,
          createdAt: orderCreatedAt,
        },
      },
      { upsert: true, returnDocument: "after" }
    );

    if (!orderDoc?._id) continue;
    const orderId = String(orderDoc._id);
    const transactionId = `seed_tx_bechedaw_${idx + 1}`;

    await payments.updateOne(
      { transactionId },
      {
        $set: {
          orderId,
          amount: listing.price,
          method: "stripe",
          status: "paid",
          gatewayResponse: {
            seeded: true,
            paymentIntent: `pi_seed_${idx + 1}`,
            currency: "bdt",
          },
        },
        $setOnInsert: {
          transactionId,
          createdAt: orderCreatedAt,
        },
      },
      { upsert: true }
    );

    // Seed 5 reviews for the first 5 delivered orders
    if (idx < SEED_REVIEW_COMMENTS.length) {
      const reviewSpec = SEED_REVIEW_COMMENTS[idx];
      await reviews.updateOne(
        { orderId },
        {
          $set: {
            reviewerId: buyerId,
            sellerId: listing.sellerId,
            listingId: listing.id,
            rating: reviewSpec.rating,
            comment: reviewSpec.comment,
          },
          $setOnInsert: {
            orderId,
            createdAt: new Date(
              orderCreatedAt.getTime() + 2 * 24 * 60 * 60 * 1000
            ),
          },
        },
        { upsert: true }
      );
    }
  }
};

const runSeed = async (): Promise<void> => {
  if (!env.MONGODB_URI) {
    throw new Error(
      "MONGODB_URI is required to run the seed script. Please configure your .env file."
    );
  }

  await connectDB();

  const userIdsByEmail = new Map<string, string>();
  for (const userConfig of seedUsers) {
    const id = await upsertSeedUser(userConfig);
    userIdsByEmail.set(userConfig.email, id);
  }

  const sellerIds = [
    userIdsByEmail.get(env.SEED_SELLER_EMAIL.toLowerCase())!,
    userIdsByEmail.get("seller2@bechedaw.com")!,
    userIdsByEmail.get("seller3@bechedaw.com")!,
  ];
  const buyerId = userIdsByEmail.get(env.SEED_BUYER_EMAIL.toLowerCase())!;

  const categoryIdByName = await upsertSeedCategories();
  const listingByTitle = await upsertSeedListings(sellerIds, categoryIdByName);
  await upsertSeedOrdersPaymentsReviews(buyerId, listingByTitle);

  const [
    usersCount,
    categoriesCount,
    listingsCount,
    ordersCount,
    paymentsCount,
    reviewsCount,
    sellerAppsCount,
    notificationsCount,
  ] = await Promise.all([
    getUsersCollection().countDocuments({}),
    getCategoriesCollection().countDocuments({}),
    getListingsCollection().countDocuments({}),
    getOrdersCollection().countDocuments({}),
    getPaymentsCollection().countDocuments({}),
    getReviewsCollection().countDocuments({}),
    getSellerApplicationsCollection().countDocuments({}),
    getNotificationsCollection().countDocuments({}),
  ]);

  console.log("\n[seed] Collection counts:");
  console.log(`  users:              ${usersCount}`);
  console.log(`  categories:         ${categoriesCount}`);
  console.log(`  listings:           ${listingsCount}`);
  console.log(`  orders:             ${ordersCount}`);
  console.log(`  payments:           ${paymentsCount}`);
  console.log(`  reviews:            ${reviewsCount}`);
  console.log(`  sellerApplications: ${sellerAppsCount}`);
  console.log(`  notifications:      ${notificationsCount}`);
  console.log("[seed] Database seeding completed successfully.");
};

runSeed()
  .catch((error) => {
    console.error("[seed] Seeding failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeDB();
  });
