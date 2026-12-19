import { GoogleGenAI } from "@google/genai";
import { env } from "../config";
import { ApiError } from "../utils";

let aiInstance: GoogleGenAI | null = null;

export const getGeminiClient = (): GoogleGenAI => {
  if (!env.GEMINI_API_KEY) {
    throw new ApiError(
      503,
      "Bechedaw Assistant is not configured. Please set GEMINI_API_KEY in your environment variables."
    );
  }

  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }

  return aiInstance;
};
