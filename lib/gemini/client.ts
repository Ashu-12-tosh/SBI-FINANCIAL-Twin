import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = process.env.GOOGLE_GEMINI_API_KEY;

if (!apiKey) {
  console.warn(
    "GOOGLE_GEMINI_API_KEY is not set — agent calls will fail until it is configured."
  );
}

const genAI = new GoogleGenerativeAI(apiKey ?? "");

// Primary model: gemini-2.5-flash-lite (fast, free tier friendly)
const PRIMARY_MODEL = "gemini-2.5-flash-lite";
const FALLBACK_MODELS = ["gemini-2.5-flash", "gemini-1.5-flash"];

const GEMINI_TIMEOUT_MS = 10000;

/** Semaphore to limit concurrent Gemini calls and avoid rate limit spikes */
class Semaphore {
  private count: number;
  private queue: Array<() => void> = [];
  constructor(limit: number) { this.count = limit; }
  async acquire(): Promise<void> {
    if (this.count > 0) { this.count--; return; }
    await new Promise<void>((res) => this.queue.push(res));
  }
  release(): void {
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      next();
    } else {
      this.count++;
    }
  }
}

const sem = new Semaphore(3);

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(`Gemini call timed out after ${ms}ms`)), ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callWithFallback(
  prompt: string,
  models: string[]
): Promise<{ text: string; modelUsed: string; tokenCount: number }> {
  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await withTimeout(model.generateContent(prompt), GEMINI_TIMEOUT_MS);
      const text = result.response.text();
      const tokenCount = result.response.usageMetadata?.totalTokenCount ?? 0;
      return { text, modelUsed: modelName, tokenCount };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("quota") || msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED")) {
        console.warn(`Gemini quota on ${modelName}, trying next model...`);
        continue;
      }
      throw err;
    }
  }
  throw new Error("All Gemini models exhausted quota");
}

export interface GeminiMeta {
  modelUsed: string;
  tokenCount: number;
}

export async function generateJSON<T>(
  prompt: string
): Promise<{ result: T; meta: GeminiMeta }> {
  await sem.acquire();
  try {
    const { text, modelUsed, tokenCount } = await callWithFallback(
      prompt,
      [PRIMARY_MODEL, ...FALLBACK_MODELS]
    );
    const cleaned = text.replace(/```json\s*|```/g, "").trim();
    try {
      return { result: JSON.parse(cleaned) as T, meta: { modelUsed, tokenCount } };
    } catch {
      throw new Error(`Gemini returned non-JSON: ${cleaned.slice(0, 200)}`);
    }
  } finally {
    sem.release();
  }
}

export async function generateText(
  prompt: string
): Promise<{ text: string; modelUsed: string; tokenCount: number }> {
  await sem.acquire();
  try {
    return await callWithFallback(prompt, [PRIMARY_MODEL, ...FALLBACK_MODELS]);
  } finally {
    sem.release();
  }
}

export function getGeminiModel() {
  return genAI.getGenerativeModel({ model: PRIMARY_MODEL });
}
