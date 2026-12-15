import "server-only";
import mammoth from "mammoth";

const MIN_MEANINGFUL_CHARS = 20;

export interface DocxExtractionResult {
  text: string;
  warnings: string[];
}

function normalizeDocxText(raw: string): string {
  return raw
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Extracts clean text from a Word (.docx) buffer using `mammoth.extractRawText`.
 */
export async function extractDocxText(
  buffer: Buffer
): Promise<DocxExtractionResult> {
  if (!buffer || buffer.length === 0) {
    throw new Error("The uploaded Word (.docx) file is empty.");
  }

  // DOCX files are ZIP archives starting with PK signature (0x50 0x4B).
  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error(
      "Invalid .docx file format. Please upload a valid Microsoft Word (.docx) document (legacy .doc files are not supported)."
    );
  }

  let extractedValue: string;
  let warnings: string[];

  try {
    const result = await mammoth.extractRawText({ buffer });
    extractedValue = normalizeDocxText(result.value ?? "");
    warnings = result.messages
      .filter((msg) => msg.type === "warning")
      .map((msg) => msg.message);
  } catch (error) {
    throw new Error(
      `Unable to parse this Word (.docx) document. The file may be corrupted or encrypted (${
        error instanceof Error ? error.message : "unknown error"
      }).`
    );
  }

  const meaningfulLength = extractedValue.replace(/\s+/g, "").length;
  if (meaningfulLength < MIN_MEANINGFUL_CHARS) {
    throw new Error(
      "This Word document does not contain enough readable text to study. If it contains only embedded screenshots, export it as a PDF so AI OCR can read it."
    );
  }

  return {
    text: extractedValue,
    warnings,
  };
}
