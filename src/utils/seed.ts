import {
  closeDB,
  connectDB,
  env,
  getCategoriesCollection,
  getUsersCollection,
} from "../config";
import { getAuth } from "../lib/auth";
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

const initialCategories = [
  {
    name: "Electronics",
    description: "Pre-owned smartphones, laptops, cameras, audio gear, and accessories.",
    image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?w=800&q=80",
    isActive: true,
  },
  {
    name: "Furniture",
    description: "Quality second-hand sofas, desks, chairs, beds, and home decor.",
    image: "https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Vehicles",
    description: "Verified used bikes, scooters, cars, and automotive accessories.",
    image: "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?w=800&q=80",
    isActive: true,
  },
  {
    name: "Books",
    description: "Academic textbooks, novels, comics, and collectible editions.",
    image: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=800&q=80",
    isActive: true,
  },
  {
    name: "Fashion",
    description: "Gently used clothing, footwear, watches, bags, and accessories.",
    image: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=800&q=80",
    isActive: true,
  },
  {
    name: "Home Appliances",
    description: "Tested refrigerators, microwaves, fans, blenders, and kitchen gear.",
    image: "https://images.unsplash.com/photo-1556911220-bff31c812dba?w=800&q=80",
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
    name: "Sample Buyer",
    email: env.SEED_BUYER_EMAIL.toLowerCase(),
    password: env.SEED_BUYER_PASSWORD,
    role: "user",
    sellerStatus: null,
    phone: "+8801700000003",
    address: "Banani, Dhaka",
  },
];

const upsertSeedUser = async (config: SeedUserConfig): Promise<void> => {
  const users = getUsersCollection();
  const auth = getAuth();

  let existing = await users.findOne({ email: config.email });

  if (!existing) {
    // Sign up via BetterAuth as a normal user (or seller) so password hashing
    // and the BetterAuth account record are created cleanly.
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

  if (existing) {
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
    console.log(
      `[seed] Ensured role="${config.role}" sellerStatus="${config.sellerStatus ?? "null"}" for ${config.email}`
    );
  }
};

const upsertSeedCategories = async (): Promise<void> => {
  const categories = getCategoriesCollection();
  let createdCount = 0;

  for (const category of initialCategories) {
    const result = await categories.updateOne(
      { name: category.name },
      {
        $setOnInsert: {
          ...category,
          createdAt: new Date(),
        },
      },
      { upsert: true }
    );

    if (result.upsertedCount > 0) {
      createdCount += 1;
    }
  }

  console.log(
    `[seed] Categories ensured (${initialCategories.length} total, ${createdCount} newly inserted).`
  );
};

const runSeed = async (): Promise<void> => {
  if (!env.MONGODB_URI) {
    throw new Error(
      "MONGODB_URI is required to run the seed script. Please configure your .env file."
    );
  }

  await connectDB();

  for (const userConfig of seedUsers) {
    await upsertSeedUser(userConfig);
  }

  await upsertSeedCategories();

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
