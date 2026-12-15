import "server-only";
import {
  YoutubeTranscript,
  YoutubeTranscriptDisabledError,
  YoutubeTranscriptError,
  YoutubeTranscriptNotAvailableError,
  YoutubeTranscriptNotAvailableLanguageError,
  YoutubeTranscriptTooManyRequestError,
  YoutubeTranscriptVideoUnavailableError,
  type TranscriptResponse,
} from "youtube-transcript";

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const OEMBED_TIMEOUT_MS = 8000;
const SEGMENT_WINDOW_SECONDS = 18;
const MAX_SEGMENT_CHARS = 360;

export interface YoutubeExtractionResult {
  videoId: string;
  canonicalUrl: string;
  title: string;
  author: string | null;
  transcript: string;
  segmentCount: number;
}

interface YoutubeOEmbedResponse {
  title?: unknown;
  author_name?: unknown;
}

/**
 * Extracts a strict 11-character YouTube video ID from standard watch, short,
 * embed, live, or youtu.be URLs.
 */
export function extractYoutubeVideoId(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      "Invalid URL format. Please paste a valid YouTube link such as https://www.youtube.com/watch?v=..."
    );
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("YouTube URL must start with http:// or https://.");
  }

  const host = parsed.hostname.toLowerCase();
  let candidate: string | null = null;

  if (host === "youtu.be") {
    const firstSegment = parsed.pathname.split("/").filter(Boolean)[0];
    candidate = firstSegment ?? null;
  } else if (
    host === "youtube.com" ||
    host === "www.youtube.com" ||
    host === "m.youtube.com"
  ) {
    const pathSegments = parsed.pathname.split("/").filter(Boolean);
    if (pathSegments[0] === "watch") {
      candidate = parsed.searchParams.get("v");
    } else if (
      pathSegments[0] === "shorts" ||
      pathSegments[0] === "embed" ||
      pathSegments[0] === "live" ||
      pathSegments[0] === "v"
    ) {
      candidate = pathSegments[1] ?? null;
    } else if (parsed.searchParams.has("v")) {
      candidate = parsed.searchParams.get("v");
    }
  } else {
    throw new Error(
      "URL must be from youtube.com or youtu.be. Other video platforms are not supported."
    );
  }

  if (!candidate || !VIDEO_ID_REGEX.test(candidate)) {
    throw new Error(
      "Could not find a valid 11-character YouTube video ID in that URL. Please check the link and try again."
    );
  }

  return candidate;
}

async function fetchYoutubeOEmbed(
  canonicalUrl: string,
  videoId: string
): Promise<{ title: string; author: string | null }> {
  const fallbackTitle = `YouTube Lecture (${videoId})`;
  const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
    canonicalUrl
  )}&format=json`;

  try {
    const response = await fetch(oembedUrl, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(OEMBED_TIMEOUT_MS),
      cache: "no-store",
    });

    if (!response.ok) {
      return { title: fallbackTitle, author: null };
    }

    const data = (await response.json()) as YoutubeOEmbedResponse;
    const title =
      typeof data.title === "string" && data.title.trim().length > 0
        ? data.title.trim()
        : fallbackTitle;
    const author =
      typeof data.author_name === "string" && data.author_name.trim().length > 0
        ? data.author_name.trim()
        : null;

    return { title, author };
  } catch {
    return { title: fallbackTitle, author: null };
  }
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10))
    )
    .replace(/\u0000/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * `youtube-transcript` returns offsets in milliseconds for srv3 XML (`<p t="ms">`)
 * and in seconds for classic XML (`<text start="s">`). Detect the unit reliably
 * from caption cue durations/steps so timestamps are always exact.
 */
function detectOffsetsInMilliseconds(items: TranscriptResponse[]): boolean {
  const positiveDurations = items
    .map((item) => item.duration)
    .filter((d) => Number.isFinite(d) && d > 0)
    .sort((a, b) => a - b);

  if (positiveDurations.length > 0) {
    const medianDuration =
      positiveDurations[Math.floor(positiveDurations.length / 2)];
    return medianDuration >= 100;
  }

  if (items.length >= 2) {
    const deltas: number[] = [];
    for (let i = 1; i < items.length; i += 1) {
      const delta = items[i].offset - items[i - 1].offset;
      if (Number.isFinite(delta) && delta > 0) {
        deltas.push(delta);
      }
    }
    if (deltas.length > 0) {
      deltas.sort((a, b) => a - b);
      const medianDelta = deltas[Math.floor(deltas.length / 2)];
      return medianDelta >= 100;
    }
  }

  const lastOffset = items[items.length - 1]?.offset ?? 0;
  return lastOffset > 36_000;
}

export function formatTimestamp(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;

  const paddedSec = String(seconds).padStart(2, "0");
  if (hours > 0) {
    const paddedMin = String(minutes).padStart(2, "0");
    return `${hours}:${paddedMin}:${paddedSec}`;
  }
  const paddedMin = String(minutes).padStart(2, "0");
  return `${paddedMin}:${paddedSec}`;
}

function formatTimestampedTranscript(items: TranscriptResponse[]): {
  formatted: string;
  segmentCount: number;
} {
  const inMs = detectOffsetsInMilliseconds(items);
  const lines: string[] = [];

  let currentStartSec: number | null = null;
  let currentBuffer: string[] = [];
  let currentCharLen = 0;

  const flushSegment = () => {
    if (currentStartSec === null || currentBuffer.length === 0) return;
    lines.push(`[${formatTimestamp(currentStartSec)}] ${currentBuffer.join(" ")}`);
    currentStartSec = null;
    currentBuffer = [];
    currentCharLen = 0;
  };

  for (const item of items) {
    const cleaned = decodeHtmlEntities(item.text);
    if (!cleaned) continue;

    const startSec = inMs ? item.offset / 1000 : item.offset;
    const safeStart = Number.isFinite(startSec) ? Math.max(0, startSec) : 0;

    if (currentStartSec === null) {
      currentStartSec = safeStart;
      currentBuffer.push(cleaned);
      currentCharLen = cleaned.length;
      continue;
    }

    const elapsed = safeStart - currentStartSec;
    if (
      elapsed >= SEGMENT_WINDOW_SECONDS ||
      currentCharLen + cleaned.length + 1 > MAX_SEGMENT_CHARS
    ) {
      flushSegment();
      currentStartSec = safeStart;
      currentBuffer.push(cleaned);
      currentCharLen = cleaned.length;
    } else {
      currentBuffer.push(cleaned);
      currentCharLen += cleaned.length + 1;
    }
  }

  flushSegment();

  return {
    formatted: lines.join("\n"),
    segmentCount: lines.length,
  };
}

function mapYoutubeError(error: unknown): Error {
  if (error instanceof YoutubeTranscriptDisabledError) {
    return new Error(
      "Captions/transcripts are disabled for this YouTube video. Try another lecture video with closed captions (CC) enabled."
    );
  }
  if (error instanceof YoutubeTranscriptVideoUnavailableError) {
    return new Error(
      "This YouTube video is private, deleted, or unavailable. Make sure the video is public or unlisted with captions enabled."
    );
  }
  if (error instanceof YoutubeTranscriptNotAvailableError) {
    return new Error(
      "No transcript could be found for this YouTube video. Ensure captions or auto-generated subtitles exist on YouTube."
    );
  }
  if (error instanceof YoutubeTranscriptNotAvailableLanguageError) {
    return new Error(
      "No captions are available in the requested transcript language for this video."
    );
  }
  if (error instanceof YoutubeTranscriptTooManyRequestError) {
    return new Error(
      "YouTube temporarily rate-limited transcript requests from this server. Please wait a minute and try again."
    );
  }
  if (error instanceof YoutubeTranscriptError) {
    return new Error(
      "Unable to retrieve captions from this YouTube video. Verify the link is public and has subtitles enabled."
    );
  }

  const msg = error instanceof Error ? error.message : "";
  if (msg.toLowerCase().includes("disabled")) {
    return new Error(
      "Captions are disabled on this YouTube video. Please choose a video with subtitles enabled."
    );
  }
  if (msg.toLowerCase().includes("unavailable")) {
    return new Error(
      "This YouTube video is unavailable or private and cannot be ingested."
    );
  }

  return new Error(
    `Failed to fetch the YouTube transcript${msg ? `: ${msg}` : ". Please try another video with captions enabled."}`
  );
}

/**
 * Extracts YouTube video metadata (via oEmbed) and timestamped transcript text.
 */
export async function extractYoutubeContent(
  youtubeUrl: string
): Promise<YoutubeExtractionResult> {
  const videoId = extractYoutubeVideoId(youtubeUrl);
  const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;

  const [meta, rawItems] = await Promise.all([
    fetchYoutubeOEmbed(canonicalUrl, videoId),
    YoutubeTranscript.fetchTranscript(videoId).catch((error: unknown) => {
      throw mapYoutubeError(error);
    }),
  ]);

  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error(
      "This YouTube video returned an empty transcript. Verify that captions (manual or auto-generated) are available on YouTube."
    );
  }

  const { formatted, segmentCount } = formatTimestampedTranscript(rawItems);
  if (formatted.replace(/\s+/g, "").length < 20) {
    throw new Error(
      "The transcript for this YouTube video contains too little spoken text to generate study materials."
    );
  }

  const headerLines = [
    `Video Title: ${meta.title}`,
    ...(meta.author ? [`Channel / Speaker: ${meta.author}`] : []),
    `Video URL: ${canonicalUrl}`,
    "",
    "=== Timestamped Transcript ===",
    formatted,
  ];

  return {
    videoId,
    canonicalUrl,
    title: meta.title,
    author: meta.author,
    transcript: headerLines.join("\n"),
    segmentCount,
  };
}
