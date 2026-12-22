import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContentMock = vi.hoisted(() => vi.fn());

vi.mock("../src/lib/gemini", () => ({
  getGeminiClient: () => ({
    models: { generateContent: generateContentMock },
  }),
}));

import * as dbConfig from "../src/config/db";
import { aiService } from "../src/modules/ai/ai.service";

const listingDoc = {
  _id: new ObjectId(),
  title: "iPhone 13 128GB Midnight",
  description: "Well-maintained used iPhone with 89% battery health.",
  price: 28500,
  condition: "used",
  location: "Dhanmondi, Dhaka",
  categoryId: new ObjectId(),
  images: ["https://example.com/iphone.jpg"],
  views: 100,
};

const mockCatalog = (listings: unknown[]) => {
  const toArray = vi.fn().mockResolvedValue(listings);
  const limit = vi.fn().mockReturnValue({ toArray });
  const sort = vi.fn().mockReturnValue({ limit });
  const find = vi.fn().mockReturnValue({ sort });

  vi.spyOn(dbConfig, "getCategoriesCollection").mockReturnValue({
    find: vi.fn().mockReturnValue({
      sort: vi.fn().mockReturnValue({ toArray: vi.fn().mockResolvedValue([]) }),
    }),
  } as never);

  vi.spyOn(dbConfig, "getListingsCollection").mockReturnValue({
    countDocuments: vi.fn().mockResolvedValue(listings.length),
    aggregate: vi.fn().mockReturnValue({
      toArray: vi.fn().mockResolvedValue([]),
    }),
    find,
  } as never);
};

describe("Bechedaw Assistant grounding and intent", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    generateContentMock.mockReset();
  });

  it("extracts budget shorthand, condition, location, and product keyword", () => {
    const intent = aiService.extractSearchIntent(
      "I need a used phone under 30k BDT in Dhaka"
    );

    expect(intent.maxPrice).toBe(30000);
    expect(intent.condition).toBe("used");
    expect(intent.location).toBe("Dhaka");
    expect(intent.keywords).toContain("phone");
  });

  it("does not treat 'in good condition' as a location", () => {
    const intent = aiService.extractSearchIntent(
      "Looking for an iPhone in good condition under 50,000"
    );

    expect(intent.location).toBeUndefined();
    expect(intent.maxPrice).toBe(50000);
  });

  it("returns no recommendations and an honest message when no listing matches", async () => {
    mockCatalog([]);
    generateContentMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await aiService.askAssistant(
      "I need a used phone under 30000 BDT in Dhaka"
    );

    expect(result.source).toBe("fallback");
    expect(result.recommendedListings).toEqual([]);
    expect(result.reply.toLowerCase()).toContain("couldn't find any active listing");
  });

  it("returns only grounded matching listings in fallback mode", async () => {
    mockCatalog([listingDoc]);
    generateContentMock.mockRejectedValue(new Error("Gemini unavailable"));

    const result = await aiService.askAssistant(
      "I need a used phone under 30000 BDT in Dhaka"
    );

    expect(result.source).toBe("fallback");
    expect(result.recommendedListings).toHaveLength(1);
    expect(result.recommendedListings[0].title).toBe(listingDoc.title);
    expect(result.reply).toContain(listingDoc.title);
  });

  it("retries the next supported Gemini model when the configured model fails", async () => {
    mockCatalog([listingDoc]);
    generateContentMock
      .mockRejectedValueOnce(new Error("models/gemini-2.5-flash is not found"))
      .mockResolvedValueOnce({ text: `Try the ${listingDoc.title}.` });

    const result = await aiService.askAssistant(
      "I need a used phone under 30000 BDT in Dhaka"
    );

    expect(result.source).toBe("gemini");
    expect(generateContentMock).toHaveBeenCalledTimes(2);
    expect(generateContentMock.mock.calls[1][0].model).toBe(
      "gemini-flash-lite-latest"
    );
    expect(result.recommendedListings[0].title).toBe(listingDoc.title);
  });
});
