import "server-only";
import { GoogleGenAI, type Content, type Part } from "@google/genai";
import type { z } from "zod";
import { getGeminiApiKey } from "@/lib/env";

export const GEMINI_FLASH_MODEL = "gemini-3.5-flash" as const;
export const GEMINI_FLASH_LITE_MODEL = "gemini-3.5-flash-lite" as const;
export const GEMINI_PRO_MODEL = "gemini-3.1-pro-preview" as const;

export type GeminiModel =
  | typeof GEMINI_FLASH_MODEL
  | typeof GEMINI_FLASH_LITE_MODEL
  | typeof GEMINI_PRO_MODEL
  | (string & {});

export interface ChatHistoryTurn {
  role: "user" | "assistant" | "model";
  content: string;
}

export interface GenerateStructuredJsonOptions<T> {
  model?: GeminiModel;
  systemInstruction?: string;
  prompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  fallbackToFlash?: boolean;
  parts?: Part[];
  temperature?: number;
}

export interface GenerateTextOptions {
  model?: GeminiModel;
  systemInstruction?: string;
  prompt: string;
  fallbackToFlash?: boolean;
  parts?: Part[];
  temperature?: number;
}

export interface StreamSseOptions {
  model?: GeminiModel;
  systemInstruction?: string;
  history?: ChatHistoryTurn[];
  userMessage: string;
  fallbackToFlash?: boolean;
  temperature?: number;
  onComplete?: (fullText: string) => Promise<void> | void;
}

export interface ExtractTextFromBinaryOptions {
  buffer: Buffer;
  mimeType: string;
  instruction?: string;
  model?: GeminiModel;
}

function createGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({ apiKey: getGeminiApiKey() });
}

function isFallbackEligibleError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  const status = (error as { status?: number; code?: number }).status ??
    (error as { status?: number; code?: number }).code;

  if (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  ) {
    return true;
  }

  return (
    msg.includes("404") ||
    msg.includes("not_found") ||
    msg.includes("no longer available") ||
    msg.includes("429") ||
    msg.includes("resource_exhausted") ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("503") ||
    msg.includes("502") ||
    msg.includes("504") ||
    msg.includes("500") ||
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("deadline exceeded")
  );
}

function getFallbackModelChain(
  requestedModel: GeminiModel,
  fallbackToFlash: boolean
): string[] {
  if (!fallbackToFlash) return [requestedModel];
  const chain = [
    requestedModel,
    GEMINI_FLASH_MODEL,
    GEMINI_FLASH_LITE_MODEL,
  ];
  return Array.from(new Set(chain));
}

function extractJsonString(raw: string): string {
  const trimmed = raw.trim();

  // Strip fenced markdown code blocks if Gemini wrapped the JSON anyway.
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    // Attempt to isolate the outermost JSON object or array.
    const firstObj = candidate.indexOf("{");
    const lastObj = candidate.lastIndexOf("}");
    const firstArr = candidate.indexOf("[");
    const lastArr = candidate.lastIndexOf("]");

    const objValid = firstObj !== -1 && lastObj > firstObj;
    const arrValid = firstArr !== -1 && lastArr > firstArr;

    if (objValid && (!arrValid || firstObj < firstArr)) {
      return candidate.slice(firstObj, lastObj + 1);
    }
    if (arrValid) {
      return candidate.slice(firstArr, lastArr + 1);
    }
    return candidate;
  }
}

async function generateContentWithFallback(params: {
  ai: GoogleGenAI;
  model: GeminiModel;
  contents: Content[];
  systemInstruction?: string;
  responseMimeType?: string;
  temperature?: number;
  fallbackToFlash: boolean;
}): Promise<{ text: string; modelUsed: string }> {
  const execute = async (targetModel: string): Promise<string> => {
    const response = await params.ai.models.generateContent({
      model: targetModel,
      contents: params.contents,
      config: {
        systemInstruction: params.systemInstruction,
        responseMimeType: params.responseMimeType,
        temperature: params.temperature,
      },
    });
    const text = response.text?.trim() ?? "";
    if (!text) {
      throw new Error(`Gemini (${targetModel}) returned an empty response.`);
    }
    return text;
  };

  const modelsToTry = getFallbackModelChain(
    params.model,
    params.fallbackToFlash
  );
  let lastError: unknown;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const targetModel = modelsToTry[i]!;
    try {
      const text = await execute(targetModel);
      return { text, modelUsed: targetModel };
    } catch (error) {
      lastError = error;
      const hasMore = i < modelsToTry.length - 1;
      if (!hasMore || !isFallbackEligibleError(error)) {
        throw error;
      }
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini request failed across all fallback models.");
}

/**
 * Generates strictly Zod-validated JSON using Gemini (`responseMimeType: "application/json"`).
 * Includes automatic Pro -> Flash fallback on 429/5xx and one repair retry if JSON/schema fails.
 */
export async function generateStructuredJson<T>(
  options: GenerateStructuredJsonOptions<T>
): Promise<T> {
  const ai = createGeminiClient();
  const model = options.model ?? GEMINI_FLASH_MODEL;
  const fallbackToFlash = options.fallbackToFlash ?? true;
  const temperature = options.temperature ?? 0.35;

  const userParts: Part[] = [
    ...(options.parts ?? []),
    { text: options.prompt },
  ];

  const baseContents: Content[] = [{ role: "user", parts: userParts }];

  const firstAttempt = await generateContentWithFallback({
    ai,
    model,
    contents: baseContents,
    systemInstruction: options.systemInstruction,
    responseMimeType: "application/json",
    temperature,
    fallbackToFlash,
  });

  const validateRaw = (
    rawText: string
  ): { ok: true; data: T } | { ok: false; errorSummary: string } => {
    const jsonString = extractJsonString(rawText);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch (parseErr) {
      return {
        ok: false,
        errorSummary: `Invalid JSON syntax: ${
          parseErr instanceof Error ? parseErr.message : "Unable to parse JSON"
        }`,
      };
    }

    const result = options.schema.safeParse(parsed);
    if (result.success) {
      return { ok: true, data: result.data };
    }

    const issues = result.error.issues
      .slice(0, 12)
      .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("; ");
    return {
      ok: false,
      errorSummary: `Schema validation failed: ${issues}`,
    };
  };

  const firstValidation = validateRaw(firstAttempt.text);
  if (firstValidation.ok) {
    return firstValidation.data;
  }

  // One targeted repair attempt using the exact validation errors.
  const repairContents: Content[] = [
    ...baseContents,
    { role: "model", parts: [{ text: firstAttempt.text }] },
    {
      role: "user",
      parts: [
        {
          text:
            `Your previous JSON output failed validation with these errors:\n${firstValidation.errorSummary}\n\n` +
            `Return ONLY valid, repaired JSON that fixes every error above and strictly satisfies the requested schema. Do not include markdown fences or extra commentary.`,
        },
      ],
    },
  ];

  const secondAttempt = await generateContentWithFallback({
    ai,
    model: firstAttempt.modelUsed,
    contents: repairContents,
    systemInstruction: options.systemInstruction,
    responseMimeType: "application/json",
    temperature: 0.15,
    fallbackToFlash,
  });

  const secondValidation = validateRaw(secondAttempt.text);
  if (secondValidation.ok) {
    return secondValidation.data;
  }

  throw new Error(
    `Gemini structured output failed validation after repair retry: ${secondValidation.errorSummary}`
  );
}

/**
 * Generates plain text or Markdown using Gemini with automatic Pro -> Flash fallback.
 */
export async function generateText(
  options: GenerateTextOptions
): Promise<string> {
  const ai = createGeminiClient();
  const model = options.model ?? GEMINI_FLASH_MODEL;
  const fallbackToFlash = options.fallbackToFlash ?? true;

  const userParts: Part[] = [
    ...(options.parts ?? []),
    { text: options.prompt },
  ];

  const { text } = await generateContentWithFallback({
    ai,
    model,
    contents: [{ role: "user", parts: userParts }],
    systemInstruction: options.systemInstruction,
    temperature: options.temperature ?? 0.6,
    fallbackToFlash,
  });

  return text;
}

/**
 * Streams a Gemini response as Server-Sent Events (`data: {"text":"..."}\n\n` ... `data: [DONE]\n\n`).
 * Supports Pro -> Flash fallback if stream initialization hits 429/5xx errors.
 */
export function streamSseResponse(options: StreamSseOptions): Response {
  const ai = createGeminiClient();
  const requestedModel = options.model ?? GEMINI_FLASH_MODEL;
  const fallbackToFlash = options.fallbackToFlash ?? true;

  const contents: Content[] = [
    ...(options.history ?? []).map((turn) => ({
      role: turn.role === "user" ? "user" : "model",
      parts: [{ text: turn.content }],
    })),
    {
      role: "user",
      parts: [{ text: options.userMessage }],
    },
  ];

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const sendEvent = (payload: string) => {
        controller.enqueue(encoder.encode(`data: ${payload}\n\n`));
      };

      const openStream = async (targetModel: string) => {
        return ai.models.generateContentStream({
          model: targetModel,
          contents,
          config: {
            systemInstruction: options.systemInstruction,
            temperature: options.temperature ?? 0.7,
          },
        });
      };

      let fullText = "";

      try {
        const modelsToTry = getFallbackModelChain(
          requestedModel,
          fallbackToFlash
        );
        let responseStream;
        let lastOpenErr: unknown;

        for (let i = 0; i < modelsToTry.length; i += 1) {
          const targetModel = modelsToTry[i]!;
          try {
            responseStream = await openStream(targetModel);
            break;
          } catch (openErr) {
            lastOpenErr = openErr;
            const hasMore = i < modelsToTry.length - 1;
            if (!hasMore || !isFallbackEligibleError(openErr)) {
              throw openErr;
            }
          }
        }

        if (!responseStream) {
          throw lastOpenErr instanceof Error
            ? lastOpenErr
            : new Error("Failed to open Gemini stream.");
        }

        for await (const chunk of responseStream) {
          const text = chunk.text;
          if (typeof text === "string" && text.length > 0) {
            fullText += text;
            sendEvent(JSON.stringify({ text }));
          }
        }

        if (options.onComplete) {
          await options.onComplete(fullText);
        }

        sendEvent("[DONE]");
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "An unexpected error occurred while streaming the AI response.";
        sendEvent(JSON.stringify({ error: message }));
        sendEvent("[DONE]");
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}

/**
 * Multimodal fallback extractor (e.g., for scanned PDFs where text parsing yields minimal text).
 */
export async function extractTextFromBinaryWithGemini(
  options: ExtractTextFromBinaryOptions
): Promise<string> {
  const ai = createGeminiClient();
  const model = options.model ?? GEMINI_FLASH_MODEL;
  const instruction =
    options.instruction ??
    "Extract all readable text, headings, bullet points, tables, code blocks, and mathematical formulas from this document verbatim in its original language. Preserve logical structure cleanly in Markdown.";

  const contents: Content[] = [
    {
      role: "user",
      parts: [
        {
          inlineData: {
            data: options.buffer.toString("base64"),
            mimeType: options.mimeType,
          },
        },
        { text: instruction },
      ],
    },
  ];

  const { text } = await generateContentWithFallback({
    ai,
    model,
    contents,
    temperature: 0.1,
    fallbackToFlash: true,
  });

  return text;
}
