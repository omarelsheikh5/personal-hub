import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/**
 * Validates that a string is a safe HTTP or HTTPS URL (blocks javascript:, data:, etc.).
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function formatDate(
  dateInput: string | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions
): string {
  if (!dateInput) return "—";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...options,
  }).format(date);
}

export function formatRelativeTime(
  dateInput: string | Date | null | undefined
): string {
  if (!dateInput) return "Never";
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (Number.isNaN(date.getTime())) return "Unknown";

  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absSeconds = Math.abs(diffSeconds);
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

  if (absSeconds < 60) {
    return rtf.format(diffSeconds, "second");
  }
  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return rtf.format(diffMinutes, "minute");
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return rtf.format(diffHours, "hour");
  }
  const diffDays = Math.round(diffHours / 24);
  if (Math.abs(diffDays) < 30) {
    return rtf.format(diffDays, "day");
  }
  const diffMonths = Math.round(diffDays / 30);
  if (Math.abs(diffMonths) < 12) {
    return rtf.format(diffMonths, "month");
  }
  return rtf.format(Math.round(diffDays / 365), "year");
}

export interface ReadSseStreamCallbacks {
  onChunk: (text: string) => void;
  onDone?: () => void;
  onError?: (errorMessage: string) => void;
}

/**
 * Client-side reader for SSE streams produced by lib/gemini.ts `streamSseResponse`.
 * Parses `data: {"text":"..."}\n\n`, `data: {"error":"..."}\n\n`, and `data: [DONE]\n\n`.
 */
export async function readSseStream(
  response: Response,
  callbacks: ReadSseStreamCallbacks
): Promise<string> {
  if (!response.ok) {
    let errorMsg = `Request failed with status ${response.status}`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json.error) errorMsg = json.error;
    } catch {
      // Response body was not JSON; keep status message.
    }
    callbacks.onError?.(errorMsg);
    throw new Error(errorMsg);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    const errorMsg = "Streaming response body is unavailable.";
    callbacks.onError?.(errorMsg);
    throw new Error(errorMsg);
  }

  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let finished = false;

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() ?? "";

      for (const rawEvent of events) {
        const lines = rawEvent
          .split("\n")
          .map((line) => line.trim())
          .filter((line) => line.startsWith("data:"));

        for (const line of lines) {
          const payload = line.slice(5).trim();
          if (!payload) continue;

          if (payload === "[DONE]") {
            finished = true;
            callbacks.onDone?.();
            return accumulated;
          }

          try {
            const parsed = JSON.parse(payload) as {
              text?: string;
              error?: string;
            };
            if (parsed.error) {
              callbacks.onError?.(parsed.error);
              throw new Error(parsed.error);
            }
            if (typeof parsed.text === "string" && parsed.text.length > 0) {
              accumulated += parsed.text;
              callbacks.onChunk(parsed.text);
            }
          } catch (parseErr) {
            if (parseErr instanceof Error && parseErr.message !== payload) {
              throw parseErr;
            }
          }
        }
      }
    }

    if (!finished) {
      callbacks.onDone?.();
    }
    return accumulated;
  } finally {
    reader.releaseLock();
  }
}
