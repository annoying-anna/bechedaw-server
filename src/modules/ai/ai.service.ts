import { type Filter } from "mongodb";
import {
  env,
  getCategoriesCollection,
  getListingsCollection,
} from "../../config";
import { getGeminiClient } from "../../lib/gemini";
import type { IListing, ListingCondition } from "../listings/listings.interface";
import { escapeRegex } from "../../utils";

interface ChatHistoryMessage {
  role: "user" | "model";
  text: string;
}

interface ExtractedSearchIntent {
  keywords: string[];
  minPrice?: number;
  maxPrice?: number;
  condition?: ListingCondition;
  location?: string;
}

export interface GroundedListing {
  id: string;
  title: string;
  price: number;
  condition: ListingCondition;
  location: string;
  categoryId: string;
  categoryName: string;
  shortDescription: string;
  image: string | null;
  views: number;
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "i",
  "me",
  "my",
  "need",
  "want",
  "looking",
  "find",
  "search",
  "show",
  "give",
  "for",
  "to",
  "of",
  "in",
  "on",
  "at",
  "with",
  "under",
  "below",
  "less",
  "than",
  "over",
  "above",
  "more",
  "max",
  "min",
  "budget",
  "price",
  "bdt",
  "tk",
  "taka",
  "is",
  "are",
  "can",
  "you",
  "please",
  "any",
  "good",
  "best",
  "cheap",
  "available",
  "how",
  "what",
  "do",
  "does",
  "buy",
  "sell",
  "used",
  "new",
  "like",
  "refurbished",
  "condition",
  "product",
  "products",
  "item",
  "items",
  "listing",
  "listings",
]);

const parseNumber = (raw: string): number | undefined => {
  const cleaned = raw.replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
};

const extractSearchIntent = (message: string): ExtractedSearchIntent => {
  const lower = message.toLowerCase();
  const intent: ExtractedSearchIntent = { keywords: [] };

  // Price extraction
  const maxMatch = lower.match(
    /(?:under|below|less\s+than|max|up\s+to|<=)\s*([\d,]+)/i
  );
  if (maxMatch?.[1]) {
    intent.maxPrice = parseNumber(maxMatch[1]);
  }

  const minMatch = lower.match(
    /(?:over|above|more\s+than|min|at\s+least|>=)\s*([\d,]+)/i
  );
  if (minMatch?.[1]) {
    intent.minPrice = parseNumber(minMatch[1]);
  }

  // Condition extraction
  if (/\blike[\s-]new\b/.test(lower)) {
    intent.condition = "like-new";
  } else if (/\brefurbished\b/.test(lower)) {
    intent.condition = "refurbished";
  } else if (/\bused\b/.test(lower)) {
    intent.condition = "used";
  } else if (/\bbrand[\s-]new\b|\bnew\b/.test(lower)) {
    intent.condition = "new";
  }

  // Lightweight location extraction ("in Dhaka", "at Banani", etc.)
  const locMatch = message.match(
    /\b(?:in|at|near)\s+([A-Za-z][A-Za-z\s]{1,25}?)(?=\s+(?:under|below|over|above|for|with|and|or)\b|[,.!?]|$)/i
  );
  if (locMatch?.[1]) {
    intent.location = locMatch[1].trim();
  }

  // Extract keywords
  const tokens = lower
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token) && !/^\d+$/.test(token));

  const locTokenSet = new Set(
    (intent.location || "").toLowerCase().split(/\s+/).filter(Boolean)
  );

  intent.keywords = Array.from(
    new Set(tokens.filter((token) => !locTokenSet.has(token)))
  ).slice(0, 6);

  return intent;
};

const fetchGroundedContext = async (message: string) => {
  const intent = extractSearchIntent(message);
  const categories = await getCategoriesCollection()
    .find({ isActive: true }, { projection: { _id: 1, name: 1, description: 1 } })
    .sort({ name: 1 })
    .toArray();

  const categoryNameById = new Map<string, string>();
  for (const cat of categories) {
    categoryNameById.set(String(cat._id), cat.name);
  }

  const baseFilter: Filter<IListing> = {
    status: { $in: ["approved", "active"] },
    isDeleted: { $ne: true },
  };

  const andConditions: Filter<IListing>[] = [baseFilter];

  if (intent.minPrice !== undefined || intent.maxPrice !== undefined) {
    const priceRange: { $gte?: number; $lte?: number } = {};
    if (intent.minPrice !== undefined) priceRange.$gte = intent.minPrice;
    if (intent.maxPrice !== undefined) priceRange.$lte = intent.maxPrice;
    andConditions.push({ price: priceRange });
  }

  if (intent.condition) {
    andConditions.push({ condition: intent.condition });
  }

  if (intent.location) {
    andConditions.push({
      location: new RegExp(escapeRegex(intent.location), "i"),
    });
  }

  if (intent.keywords.length > 0) {
    const keywordOr: Filter<IListing>[] = [];
    for (const kw of intent.keywords) {
      const rx = new RegExp(escapeRegex(kw), "i");
      keywordOr.push({ title: rx }, { description: rx });
    }
    andConditions.push({ $or: keywordOr });
  }

  const listingsCol = getListingsCollection();
  const specificFilter: Filter<IListing> =
    andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

  let matchedListings = await listingsCol
    .find(specificFilter)
    .sort({ isFeatured: -1, views: -1, createdAt: -1 })
    .limit(10)
    .toArray();

  const exactMatchFound = matchedListings.length > 0 && intent.keywords.length +
    (intent.condition ? 1 : 0) +
    (intent.location ? 1 : 0) +
    (intent.minPrice !== undefined || intent.maxPrice !== undefined ? 1 : 0) > 0;

  if (matchedListings.length === 0) {
    // Provide up to 8 real recent/popular listings so the model can still be helpful without hallucinating
    matchedListings = await listingsCol
      .find(baseFilter)
      .sort({ isFeatured: -1, views: -1, createdAt: -1 })
      .limit(8)
      .toArray();
  }

  const groundedListings: GroundedListing[] = matchedListings.map((item) => ({
    id: String(item._id),
    title: item.title,
    price: item.price,
    condition: item.condition,
    location: item.location,
    categoryId: String(item.categoryId),
    categoryName: categoryNameById.get(String(item.categoryId)) || "General",
    shortDescription:
      item.description.length > 160
        ? `${item.description.slice(0, 157)}...`
        : item.description,
    image: item.images?.[0] ?? null,
    views: item.views ?? 0,
  }));

  return {
    categories: categories.map((c) => ({
      id: String(c._id),
      name: c.name,
      description: c.description,
    })),
    groundedListings,
    exactMatchFound,
  };
};

const buildSystemInstruction = (
  categories: Array<{ name: string; description: string }>,
  listings: GroundedListing[],
  exactMatchFound: boolean
): string => {
  return [
    "You are Bechedaw Assistant, the official AI shopping assistant for Bechedaw.com, a trusted community marketplace for pre-owned goods.",
    "STRICT GROUNDING RULES:",
    "- ONLY recommend listings from the AVAILABLE LISTINGS JSON below.",
    "- NEVER invent, fabricate, or assume listings, prices, stock, or seller contact details.",
    "- Prices are in BDT. Always quote the exact price, condition, and location from the provided data.",
    "- If no listing in AVAILABLE LISTINGS fits what the user asked for, clearly say so and suggest adjusting their price range, condition, location, or browsing the listed categories.",
    exactMatchFound
      ? "- The listings below matched the user's query criteria."
      : "- Note: No exact database match was found for the user's filters; the listings below are alternative active listings currently on the platform.",
    "",
    "PLATFORM KNOWLEDGE (FAQ):",
    "- Conditions: new, like-new, used, refurbished.",
    "- Buying flow: Browse approved listings -> Place order -> Complete secure online payment via Stripe -> Seller ships item -> Buyer marks order as delivered -> Buyer may leave one review per delivered order.",
    "- Selling flow: Register with role 'Sell' (starts pending) or apply via Become a Seller -> Admin reviews and approves -> Approved sellers create listings (submitted as pending until admin approves).",
    "- Safety: Never share API keys or private user data; encourage payments strictly through Bechedaw.com's Stripe checkout.",
    "",
    "RESPONSE STYLE:",
    "- Be friendly, concise, and practical.",
    "- Reference exact listing titles when recommending items so the UI can highlight matching cards.",
    "",
    `ACTIVE CATEGORIES:\n${JSON.stringify(categories)}`,
    "",
    `AVAILABLE LISTINGS:\n${JSON.stringify(listings)}`,
  ].join("\n");
};

const buildGroundedFallbackReply = (
  message: string,
  categories: Array<{ name: string; description: string }>,
  listings: GroundedListing[],
  exactMatchFound: boolean
): string => {
  const lower = message.toLowerCase();

  if (/\b(seller|sell|apply|approval|verify|verified)\b/.test(lower)) {
    return "To become a verified seller on Bechedaw.com, register with the 'I want to Sell' option or submit an application on the Become a Seller page. Once an admin approves your seller account, you can create listings (which go live after admin moderation).";
  }

  if (/\b(stripe|pay|payment|checkout|refund|protection)\b/.test(lower)) {
    return "All online purchases on Bechedaw.com use Stripe Checkout with server-side verification and duplicate-payment protection. After payment succeeds, your order is confirmed and the listing is marked sold; once delivered, you can mark it delivered and leave a verified review.";
  }

  if (listings.length > 0) {
    const top = listings.slice(0, 4);
    const lines = top.map(
      (item) =>
        `• ${item.title} — ${item.price.toLocaleString("en-US")} BDT (${item.condition}, ${item.location})`
    );
    const intro = exactMatchFound
      ? "Here are matching pre-owned listings currently available on Bechedaw.com:"
      : "I couldn't find an exact match for every filter, but here are active listings currently available on Bechedaw.com:";
    return `${intro}\n\n${lines.join("\n")}`;
  }

  const catNames = categories.map((c) => c.name).join(", ");
  return `No matching active listings were found right now. Try broadening your budget or location, or browse our categories: ${catNames || "Electronics, Furniture, Vehicles, Books, Fashion, Home Appliances"}.`;
};

const askAssistant = async (
  message: string,
  history: ChatHistoryMessage[] = []
) => {
  const ai = getGeminiClient();
  const { categories, groundedListings, exactMatchFound } =
    await fetchGroundedContext(message);

  let reply = "";
  let usedFallback = false;

  try {
    const systemInstruction = buildSystemInstruction(
      categories,
      groundedListings,
      exactMatchFound
    );

    const contents = [
      ...history.map((item) => ({
        role: item.role,
        parts: [{ text: item.text }],
      })),
      {
        role: "user" as const,
        parts: [{ text: message }],
      },
    ];

    const response = await ai.models.generateContent({
      model: env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature: 0.4,
      },
    });
    reply = (response.text || "").trim();
  } catch (err) {
    console.warn(
      "[Bechedaw Assistant] Gemini unavailable, using grounded DB fallback:",
      err instanceof Error ? err.message : err
    );
    usedFallback = true;
    reply = buildGroundedFallbackReply(
      message,
      categories,
      groundedListings,
      exactMatchFound
    );
  }

  if (!reply) {
    reply = buildGroundedFallbackReply(
      message,
      categories,
      groundedListings,
      exactMatchFound
    );
  }

  // Only return real DB listings; prioritize those explicitly mentioned in the AI reply
  const lowerReply = reply.toLowerCase();
  const mentioned = groundedListings.filter((item) =>
    lowerReply.includes(item.title.toLowerCase())
  );

  const recommendedListings =
    mentioned.length > 0
      ? mentioned.slice(0, 6)
      : exactMatchFound || usedFallback
        ? groundedListings.slice(0, 4)
        : [];

  return {
    reply,
    recommendedListings,
  };
};

export const aiService = {
  extractSearchIntent,
  askAssistant,
};
