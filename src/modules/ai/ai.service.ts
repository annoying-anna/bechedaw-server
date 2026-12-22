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
  "we",
  "us",
  "our",
  "you",
  "your",
  "yours",
  "need",
  "want",
  "looking",
  "find",
  "search",
  "show",
  "give",
  "see",
  "tell",
  "list",
  "browse",
  "for",
  "to",
  "of",
  "in",
  "on",
  "at",
  "with",
  "about",
  "from",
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
  "was",
  "were",
  "be",
  "been",
  "do",
  "does",
  "did",
  "have",
  "has",
  "had",
  "can",
  "could",
  "would",
  "should",
  "will",
  "please",
  "any",
  "all",
  "everything",
  "some",
  "many",
  "much",
  "total",
  "count",
  "number",
  "there",
  "here",
  "these",
  "those",
  "good",
  "best",
  "cheap",
  "available",
  "currently",
  "how",
  "what",
  "which",
  "where",
  "who",
  "when",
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
  "category",
  "categories",
  "hi",
  "hello",
  "hey",
  "thanks",
  "thank",
  "ok",
  "okay",
  "help",
  "ikneed",
]);

// Product keyword synonyms so natural queries ("phone") match catalog titles ("iPhone").
const KEYWORD_SYNONYMS: Record<string, string[]> = {
  phone: ["phone", "iphone", "smartphone", "mobile"],
  smartphone: ["smartphone", "phone", "iphone", "mobile"],
  mobile: ["mobile", "phone", "iphone"],
  iphone: ["iphone", "phone", "smartphone"],
  laptop: ["laptop", "macbook", "notebook"],
  macbook: ["macbook", "laptop"],
  computer: ["computer", "laptop", "macbook", "pc"],
  pc: ["pc", "laptop", "computer", "macbook"],
  bike: ["bike", "motorcycle", "yamaha", "suzuki", "honda", "bajaj"],
  motorcycle: ["motorcycle", "bike", "yamaha", "suzuki", "honda", "bajaj"],
  tv: ["tv", "television", "smart tv"],
  television: ["television", "tv"],
  camera: ["camera", "dslr", "mirrorless"],
  headphone: ["headphone", "headphones", "earphone", "earphones", "airpods"],
  headphones: ["headphones", "headphone", "earphone", "earphones", "airpods"],
  earphone: ["earphone", "earphones", "headphone", "headphones", "airpods"],
  watch: ["watch", "smartwatch"],
  fridge: ["fridge", "refrigerator"],
  refrigerator: ["refrigerator", "fridge"],
  ac: ["ac", "air conditioner"],
  sofa: ["sofa", "couch"],
  book: ["book", "books", "textbook", "novel"],
  books: ["books", "book", "textbook", "novel"],
  shoe: ["shoe", "shoes", "sneaker", "sneakers"],
  shoes: ["shoes", "shoe", "sneaker", "sneakers"],
};

const expandKeywordTerms = (keyword: string): string[] => {
  const direct = KEYWORD_SYNONYMS[keyword];
  if (direct) return Array.from(new Set([keyword, ...direct]));
  for (const [key, terms] of Object.entries(KEYWORD_SYNONYMS)) {
    if (key.endsWith("s") && key.slice(0, -1) === keyword) {
      return Array.from(new Set([keyword, ...terms]));
    }
  }
  return [keyword];
};

const parseNumber = (raw: string): number | undefined => {
  const cleaned = raw.replace(/,/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
};

const normalizeBudgetShorthand = (text: string): string =>
  text.replace(/\b(\d+(?:\.\d+)?)\s*k\b/gi, (_match, value: string) =>
    String(Math.round(Number(value) * 1000))
  );

const extractSearchIntent = (message: string): ExtractedSearchIntent => {
  const lower = normalizeBudgetShorthand(message.toLowerCase());
  const intent: ExtractedSearchIntent = { keywords: [] };

  // Price extraction
  const maxMatch = lower.match(
    /(?:under|below|less\s+than|max|up\s+to|within|<=)\s*(?:bdt|tk|taka)?\s*([\d,]+)/i
  );
  if (maxMatch?.[1]) {
    intent.maxPrice = parseNumber(maxMatch[1]);
  }

  const minMatch = lower.match(
    /(?:over|above|more\s+than|min|at\s+least|from|>=)\s*(?:bdt|tk|taka)?\s*([\d,]+)/i
  );
  if (minMatch?.[1]) {
    intent.minPrice = parseNumber(minMatch[1]);
  }

  // Support ranges like "between 20,000 and 40,000"
  const rangeMatch = lower.match(
    /(?:between|from)\s*([\d,]+)\s*(?:and|to|-)\s*([\d,]+)/i
  );
  if (rangeMatch?.[1] && rangeMatch?.[2]) {
    intent.minPrice = parseNumber(rangeMatch[1]);
    intent.maxPrice = parseNumber(rangeMatch[2]);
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
    const candidate = locMatch[1].trim();
    const isConditionPhrase =
      /\b(good|bad|working|excellent|mint|condition|new|used|like|perfect|great)\b/i.test(
        candidate
      );
    if (!isConditionPhrase) {
      intent.location = candidate;
    }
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
  const matchedCategoryIds: string[] = [];
  const lowerMessage = message.toLowerCase();

  for (const cat of categories) {
    const idStr = String(cat._id);
    categoryNameById.set(idStr, cat.name);
    const catLower = cat.name.toLowerCase();
    if (
      lowerMessage.includes(catLower) ||
      intent.keywords.some((kw) => catLower.includes(kw) && kw.length >= 4)
    ) {
      matchedCategoryIds.push(idStr);
    }
  }

  const baseFilter: Filter<IListing> = {
    status: { $in: ["approved", "active"] },
    isDeleted: { $ne: true },
  };

  const listingsCol = getListingsCollection();
  const [totalActiveCount, categoryCountsRaw] = await Promise.all([
    listingsCol.countDocuments(baseFilter),
    listingsCol
      .aggregate<{ _id: string; count: number }>([
        { $match: baseFilter },
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const countByCategoryId = new Map<string, number>();
  for (const row of categoryCountsRaw) {
    countByCategoryId.set(String(row._id), row.count);
  }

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

  if (matchedCategoryIds.length > 0) {
    andConditions.push({ categoryId: { $in: matchedCategoryIds } });
  }

  const nonCategoryKeywords = intent.keywords.filter(
    (kw) =>
      !categories.some((c) => c.name.toLowerCase().includes(kw) && kw.length >= 4)
  );

  if (nonCategoryKeywords.length > 0) {
    const keywordOr: Filter<IListing>[] = [];
    for (const kw of nonCategoryKeywords) {
      const terms = expandKeywordTerms(kw);
      const pattern = terms.map((term) => escapeRegex(term)).join("|");
      const rx = new RegExp(`(?:^|[^a-z0-9])(?:${pattern})`, "i");
      keywordOr.push({ title: rx }, { description: rx });
    }
    andConditions.push({ $or: keywordOr });
  }

  const specificFilter: Filter<IListing> =
    andConditions.length === 1 ? andConditions[0] : { $and: andConditions };

  const hasSpecificCriteria =
    nonCategoryKeywords.length > 0 ||
    matchedCategoryIds.length > 0 ||
    Boolean(intent.condition) ||
    Boolean(intent.location) ||
    intent.minPrice !== undefined ||
    intent.maxPrice !== undefined;

  let matchedListings = await listingsCol
    .find(specificFilter)
    .sort({ isFeatured: -1, views: -1, createdAt: -1 })
    .limit(10)
    .toArray();

  const exactMatchFound = matchedListings.length > 0 && hasSpecificCriteria;

  // For specific queries with no match, return an empty result so the assistant
  // honestly says nothing matches instead of recommending unrelated/over-budget items.
  if (matchedListings.length === 0 && !hasSpecificCriteria) {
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
    totalActiveCount,
    categories: categories.map((c) => ({
      id: String(c._id),
      name: c.name,
      description: c.description,
      activeListingsCount: countByCategoryId.get(String(c._id)) ?? 0,
    })),
    groundedListings,
    exactMatchFound,
    hasSpecificCriteria,
    intent,
  };
};

const buildSystemInstruction = (
  totalActiveCount: number,
  categories: Array<{
    name: string;
    description: string;
    activeListingsCount: number;
  }>,
  listings: GroundedListing[],
  exactMatchFound: boolean,
  hasSpecificCriteria: boolean
): string => {
  const matchingNote =
    listings.length === 0 && hasSpecificCriteria
      ? "- No listing currently matches the user's filters. AVAILABLE LISTINGS is empty: DO NOT recommend any listing. Say clearly that no exact match exists and suggest adjusting the budget, condition, location, or category."
      : exactMatchFound
        ? "- The listings below matched the user's query criteria."
        : "- This is a general catalog/browsing query; the listings below are top active listings currently on the platform.";

  return [
    "You are Bechedaw Assistant, the official AI shopping assistant for Bechedaw.com, a trusted community marketplace for pre-owned goods in Bangladesh.",
    "STRICT GROUNDING RULES:",
    `- Total active approved listings currently on Bechedaw.com: ${totalActiveCount}.`,
    "- ONLY recommend listings from the AVAILABLE LISTINGS JSON below.",
    "- NEVER invent, fabricate, or assume listings, prices, stock, or seller contact details.",
    "- Prices are in BDT. Always quote the exact price, condition, and location from the provided data.",
    "- If the user asks how many products exist or wants to see everything, state the exact total count and category breakdown, highlight top items below, and guide them to /listings to browse all items.",
    "- Never recommend a listing that violates the user's stated budget, condition, or location filters. If no listing matches, say so honestly.",
    "- If no listing in AVAILABLE LISTINGS fits what the user asked for, clearly say so and suggest adjusting their price range, condition, location, or browsing the listed categories.",
    matchingNote,
    "",
    "PLATFORM KNOWLEDGE (FAQ):",
    "- Conditions: new, like-new, used, refurbished.",
    "- Buying flow: Browse approved listings -> Place order -> Complete secure online payment via Stripe -> Seller ships item -> Buyer marks order as delivered -> Buyer may leave one review per delivered order.",
    "- Selling flow: Register with 'I want to Sell' (starts pending) or apply via Become a Seller -> Admin reviews and approves -> Approved sellers create listings (submitted as pending until admin approves).",
    "- Safety: Never share API keys or private user data; encourage payments strictly through Bechedaw.com's Stripe checkout.",
    "",
    "RESPONSE STYLE:",
    "- Be friendly, concise, and practical.",
    "- Reference exact listing titles when recommending items so the UI can highlight matching cards.",
    "",
    `ACTIVE CATEGORIES WITH COUNTS:\n${JSON.stringify(categories)}`,
    "",
    `AVAILABLE LISTINGS:\n${JSON.stringify(listings)}`,
  ].join("\n");
};

const describeFilters = (intent: ExtractedSearchIntent): string => {
  const parts: string[] = [];
  if (intent.condition) parts.push(intent.condition);
  if (intent.minPrice !== undefined && intent.maxPrice !== undefined) {
    parts.push(`${intent.minPrice.toLocaleString("en-US")}–${intent.maxPrice.toLocaleString("en-US")} BDT`);
  } else if (intent.maxPrice !== undefined) {
    parts.push(`under ${intent.maxPrice.toLocaleString("en-US")} BDT`);
  } else if (intent.minPrice !== undefined) {
    parts.push(`over ${intent.minPrice.toLocaleString("en-US")} BDT`);
  }
  if (intent.location) parts.push(`in ${intent.location}`);
  if (intent.keywords.length > 0) parts.push(`matching "${intent.keywords.join(" ")}"`);
  return parts.join(", ");
};

const buildGroundedFallbackReply = (
  message: string,
  totalActiveCount: number,
  categories: Array<{
    name: string;
    description: string;
    activeListingsCount: number;
  }>,
  listings: GroundedListing[],
  exactMatchFound: boolean,
  hasSpecificCriteria: boolean,
  intent: ExtractedSearchIntent
): string => {
  const lower = message.toLowerCase();
  const categoryBreakdown = categories
    .map((c) => `${c.name} (${c.activeListingsCount})`)
    .join(", ");

  if (/^(hi|hello|hey|salam|assalamu)/i.test(lower.trim())) {
    return `Hello! Welcome to Bechedaw.com. We currently have ${totalActiveCount} verified pre-owned listings across ${categories.length} categories (${categoryBreakdown}). Ask me to find items by budget, condition, or city — or ask how buying, Stripe payments, or seller approval works!`;
  }

  if (
    /\b(how\s+many|total|all\s+products|all\s+listings|everything|ikneed\s+all|need\s+all|show\s+all)\b/i.test(
      lower
    )
  ) {
    const top = listings.slice(0, 6);
    const lines = top.map(
      (item) =>
        `• ${item.title} — ${item.price.toLocaleString("en-US")} BDT (${item.condition}, ${item.location})`
    );
    return `Bechedaw.com currently has ${totalActiveCount} active approved listings across ${categories.length} categories: ${categoryBreakdown}.\n\nHere are ${top.length} featured & popular picks right now (visit Browse Listings to filter all ${totalActiveCount}):\n\n${lines.join("\n")}`;
  }

  if (/\b(categor(y|ies)|departments|what\s+do\s+you\s+sell)\b/i.test(lower)) {
    return `We have ${categories.length} active categories totaling ${totalActiveCount} listings: ${categoryBreakdown}. Tell me which category and budget you're shopping for!`;
  }

  if (/\b(seller|sell|apply|approval|verify|verified)\b/.test(lower)) {
    return "To become a verified seller on Bechedaw.com, register with 'I want to Sell' or submit an application on the Become a Seller page. Once an admin approves your seller account, you can create listings (which go live after admin moderation).";
  }

  if (/\b(stripe|pay|payment|checkout|refund|protection)\b/.test(lower)) {
    return "All online purchases on Bechedaw.com use Stripe Checkout with server-side verification and duplicate-payment protection. After payment succeeds, your order is confirmed and the listing is marked sold; once delivered, you can mark it delivered and leave a verified review.";
  }

  if (/\b(how\s+to\s+buy|order|shipping|deliver|review|safe|trust)\b/.test(lower)) {
    return "Buying on Bechedaw.com is simple: 1) Browse approved listings, 2) Place an order & pay securely via Stripe Checkout, 3) Track shipment from your dashboard and mark as delivered when received, 4) Leave one verified review per delivered order.";
  }

  if (listings.length > 0) {
    const top = listings.slice(0, 4);
    const lines = top.map(
      (item) =>
        `• ${item.title} — ${item.price.toLocaleString("en-US")} BDT (${item.condition}, ${item.location})`
    );
    const intro = exactMatchFound
      ? "Here are matching pre-owned listings currently available on Bechedaw.com:"
      : `Here are ${top.length} featured & popular picks from our ${totalActiveCount} active listings on Bechedaw.com:`;
    return `${intro}\n\n${lines.join("\n")}`;
  }

  if (hasSpecificCriteria && listings.length === 0) {
    const filterText = describeFilters(intent);
    return `I couldn't find any active listing matching ${filterText ? `all of those filters (${filterText})` : "your filters"}. We currently have ${totalActiveCount} approved listings across ${categories.length} categories (${categoryBreakdown}). Try increasing your budget, choosing a different condition or location, or browse all listings at /listings.`;
  }

  return `We currently have ${totalActiveCount} active listings across ${categoryBreakdown || "multiple categories"}. Try broadening your budget or location, or visit Browse Listings to explore all items.`;
};

const GEMINI_FALLBACK_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.1-flash-lite",
  "gemini-flash-latest",
];

const askAssistant = async (
  message: string,
  history: ChatHistoryMessage[] = []
) => {
  const ai = getGeminiClient();
  const {
    totalActiveCount,
    categories,
    groundedListings,
    exactMatchFound,
    hasSpecificCriteria,
    intent,
  } = await fetchGroundedContext(message);

  let reply = "";
  let usedFallback = false;

  const fallbackReply = () =>
    buildGroundedFallbackReply(
      message,
      totalActiveCount,
      categories,
      groundedListings,
      exactMatchFound,
      hasSpecificCriteria,
      intent
    );

  try {
    const systemInstruction = buildSystemInstruction(
      totalActiveCount,
      categories,
      groundedListings,
      exactMatchFound,
      hasSpecificCriteria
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

    const modelCandidates = Array.from(
      new Set(
        [env.GEMINI_MODEL, ...GEMINI_FALLBACK_MODELS].filter(
          (model): model is string => Boolean(model)
        )
      )
    );

    let lastError: unknown;
    for (const model of modelCandidates) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            temperature: 0.4,
          },
        });
        const text = (response.text || "").trim();
        if (text) {
          reply = text;
          break;
        }
      } catch (err) {
        lastError = err;
        const reason = err instanceof Error ? err.message : String(err);
        console.warn(
          `[Bechedaw Assistant] Gemini model "${model}" failed, trying next:`,
          reason
        );
      }
    }

    if (!reply) {
      throw lastError instanceof Error
        ? lastError
        : new Error("Gemini returned an empty response");
    }
  } catch (err) {
    const safeReason =
      err instanceof Error ? err.message : "Gemini request failed";
    console.warn(
      "[Bechedaw Assistant] Gemini unavailable, using grounded DB fallback:",
      safeReason
    );
    usedFallback = true;
    reply = fallbackReply();
  }

  if (!reply) {
    usedFallback = true;
    reply = fallbackReply();
  }

  // Only return real DB listings; prioritize those explicitly mentioned in the AI reply
  const lowerReply = reply.toLowerCase();
  const mentioned = groundedListings.filter((item) =>
    lowerReply.includes(item.title.toLowerCase())
  );

  const recommendedListings =
    mentioned.length > 0
      ? mentioned.slice(0, 6)
      : exactMatchFound || !hasSpecificCriteria
        ? groundedListings.slice(0, 6)
        : [];

  return {
    reply,
    recommendedListings,
    source: usedFallback ? ("fallback" as const) : ("gemini" as const),
  };
};

export const aiService = {
  extractSearchIntent,
  askAssistant,
};
