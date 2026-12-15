import "server-only";
import { createRequire } from "module";
import type PdfParse from "pdf-parse";
import { extractTextFromBinaryWithGemini } from "@/lib/gemini";

type PdfParseFn = typeof PdfParse;

// Load the core parser directly to avoid pdf-parse/index.js's `!module.parent`
// debug check that tries to read `./test/data/05-versions-space.pdf` under ESM.
let cachedPdfParse: PdfParseFn | null = null;
function getPdfParser(): PdfParseFn {
  if (!cachedPdfParse) {
    const nodeRequire = createRequire(import.meta.url);
    cachedPdfParse = nodeRequire("pdf-parse/lib/pdf-parse.js") as PdfParseFn;
  }
  return cachedPdfParse;
}

const MIN_MEANINGFUL_CHARS = 80;
const MAX_GEMINI_OCR_BYTES = 20 * 1024 * 1024; // 20MB inlineData safety cap

export interface PdfExtractionResult {
  text: string;
  pageCount: number | null;
  usedOcrFallback: boolean;
}

function normalizeExtractedText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function countMeaningfulChars(text: string): number {
  return text.replace(/\s+/g, "").length;
}

function isEncryptedOrPasswordError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes("password") ||
    msg.includes("encrypted") ||
    msg.includes("encryption") ||
    msg.includes("need a password")
  );
}

function isCorruptPdfError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes("invalid pdf") ||
    msg.includes("formaterror") ||
    msg.includes("bad xref") ||
    msg.includes("startxref") ||
    msg.includes("unexpected eof") ||
    msg.includes("corrupt") ||
    msg.includes("not a pdf")
  );
}

function hasPdfHeader(buffer: Buffer): boolean {
  // PDF spec allows leading bytes before %PDF- within first 1024 bytes.
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString("latin1");
  return head.includes("%PDF-");
}

/**
 * Extracts readable text from a PDF buffer using `pdf-parse`.
 * Automatically falls back to Gemini 2.5 Flash multimodal OCR when the PDF
 * appears to be scanned or image-based (< 80 non-whitespace characters).
 */
export async function extractPdfText(
  buffer: Buffer
): Promise<PdfExtractionResult> {
  if (!buffer || buffer.length === 0) {
    throw new Error("The uploaded PDF file is empty.");
  }

  if (!hasPdfHeader(buffer)) {
    throw new Error(
      "The uploaded file does not appear to be a valid PDF document."
    );
  }

  let parsedText = "";
  let pageCount: number | null = null;

  try {
    const pdfParse = getPdfParser();
    const parsed = await pdfParse(buffer);
    parsedText = normalizeExtractedText(parsed.text ?? "");
    pageCount =
      typeof parsed.numpages === "number" && parsed.numpages > 0
        ? parsed.numpages
        : null;
  } catch (error) {
    if (isEncryptedOrPasswordError(error)) {
      throw new Error(
        "This PDF is password-protected or encrypted. Please remove the password protection and upload it again."
      );
    }

    if (isCorruptPdfError(error)) {
      throw new Error(
        "This PDF file appears to be corrupted or unreadable. Try re-exporting it as a standard PDF and uploading again."
      );
    }

    throw new Error(
      `Unable to read this PDF document: ${
        error instanceof Error ? error.message : "unknown parsing error"
      }.`
    );
  }

  if (countMeaningfulChars(parsedText) >= MIN_MEANINGFUL_CHARS) {
    return {
      text: parsedText,
      pageCount,
      usedOcrFallback: false,
    };
  }

  // Scanned or image-only PDF fallback via Gemini multimodal extraction.
  if (buffer.byteLength > MAX_GEMINI_OCR_BYTES) {
    throw new Error(
      "This PDF appears to be scanned (no selectable text found) and exceeds the 20MB limit for automatic AI OCR. Please compress the PDF or run OCR before uploading."
    );
  }

  let ocrText: string;
  try {
    const rawOcr = await extractTextFromBinaryWithGemini({
      buffer,
      mimeType: "application/pdf",
      instruction:
        "This PDF appears to be scanned or image-heavy. Extract all readable text, slide titles, headings, bullet points, tables, diagrams descriptions, code snippets, and mathematical formulas faithfully in the document's original language. Clearly separate pages using headings like '=== Page 1 ===' when page boundaries are visible.",
    });
    ocrText = normalizeExtractedText(rawOcr);
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : "AI OCR fallback failed";
    throw new Error(
      `This PDF contains very little selectable text (likely scanned images), and automatic AI text extraction failed: ${detail}`
    );
  }

  if (countMeaningfulChars(ocrText) < 20) {
    throw new Error(
      "No readable text could be extracted from this PDF, even after visual OCR. Please verify the file is not blank or heavily obscured."
    );
  }

  return {
    text: ocrText,
    pageCount,
    usedOcrFallback: true,
  };
}
