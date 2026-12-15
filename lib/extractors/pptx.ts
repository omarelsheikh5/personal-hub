import "server-only";
import JSZip from "jszip";
import { parseStringPromise } from "xml2js";

export interface PptxExtractionResult {
  text: string;
  slideCount: number;
  notesSlideCount: number;
}

interface SlideEntry {
  slideNumber: number;
  zipPath: string;
}

interface XmlChildNode {
  "#name"?: string;
  _?: string;
  $$?: XmlChildNode[];
  $?: Record<string, string>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isXmlChildNode(value: unknown): value is XmlChildNode {
  return isRecord(value);
}

function extractTextRunsFromNode(node: XmlChildNode, parts: string[]): void {
  const tagName = (node["#name"] ?? "").toLowerCase();

  if (tagName === "a:t" || tagName === "t") {
    if (typeof node._ === "string") {
      parts.push(node._);
    }
    return;
  }

  if (tagName === "a:br" || tagName === "br") {
    parts.push("\n");
    return;
  }

  if (tagName === "a:tab" || tagName === "tab") {
    parts.push("\t");
    return;
  }

  if (Array.isArray(node.$$)) {
    for (const child of node.$$) {
      if (isXmlChildNode(child)) {
        extractTextRunsFromNode(child, parts);
      }
    }
  }
}

function collectParagraphsFromNode(
  node: XmlChildNode,
  paragraphs: string[]
): void {
  const tagName = (node["#name"] ?? "").toLowerCase();

  if (tagName === "a:p" || tagName === "p") {
    const runParts: string[] = [];
    extractTextRunsFromNode(node, runParts);
    const paragraphText = runParts
      .join("")
      .replace(/\u0000/g, "")
      .replace(/[ \t]+\n/g, "\n")
      .trim();

    if (paragraphText.length > 0) {
      paragraphs.push(paragraphText);
    }
    return;
  }

  if (Array.isArray(node.$$)) {
    for (const child of node.$$) {
      if (isXmlChildNode(child)) {
        collectParagraphsFromNode(child, paragraphs);
      }
    }
  }
}

async function extractTextFromSlideXml(xml: string): Promise<string> {
  const parsed: unknown = await parseStringPromise(xml, {
    explicitArray: true,
    explicitChildren: true,
    preserveChildrenOrder: true,
    charsAsChildren: false,
    trim: false,
  });

  if (!isRecord(parsed)) {
    return "";
  }

  const paragraphs: string[] = [];
  for (const rootValue of Object.values(parsed)) {
    if (isXmlChildNode(rootValue)) {
      collectParagraphsFromNode(rootValue, paragraphs);
    }
  }

  return paragraphs
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function resolveNotesSlidePath(
  zip: JSZip,
  slideNumber: number
): Promise<string | null> {
  // Prefer explicit OOXML slide relationship so sparse speaker notes always map to the right slide.
  const relsPath = `ppt/slides/_rels/slide${slideNumber}.xml.rels`;
  const relsFile = zip.file(relsPath);

  if (relsFile) {
    try {
      const relsXml = await relsFile.async("string");
      const parsed: unknown = await parseStringPromise(relsXml, {
        explicitArray: true,
      });

      if (isRecord(parsed) && isRecord(parsed.Relationships)) {
        const relationships = parsed.Relationships.Relationship;
        if (Array.isArray(relationships)) {
          for (const rel of relationships) {
            if (!isRecord(rel) || !isRecord(rel.$)) continue;
            const target = rel.$.Target;
            const type = rel.$.Type;
            const isNotesRel =
              typeof type === "string" &&
              type.toLowerCase().includes("notesslide");
            if (isNotesRel && typeof target === "string") {
              const normalized = target
                .replace(/^\.\.\//, "ppt/")
                .replace(/^\//, "");
              const resolved = normalized.startsWith("ppt/")
                ? normalized
                : `ppt/slides/${normalized}`;
              if (zip.file(resolved)) {
                return resolved;
              }
            }
          }
        }
      }
    } catch {
      // Fall back to direct index matching below if .rels XML is malformed.
    }
  }

  const directNotesPath = `ppt/notesSlides/notesSlide${slideNumber}.xml`;
  return zip.file(directNotesPath) ? directNotesPath : null;
}

/**
 * Extracts slide text (`<a:t>`) and matching speaker notes from a PowerPoint (.pptx) buffer.
 * Slides are strictly ordered numerically (`1, 2, ..., 10`).
 */
export async function extractPptxText(
  buffer: Buffer
): Promise<PptxExtractionResult> {
  if (!buffer || buffer.length === 0) {
    throw new Error("The uploaded PowerPoint (.pptx) file is empty.");
  }

  if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
    throw new Error(
      "Invalid .pptx file format. Please upload a valid Microsoft PowerPoint (.pptx) presentation (legacy .ppt files are not supported)."
    );
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch (error) {
    throw new Error(
      `Unable to open this PowerPoint (.pptx) archive. The file may be corrupted or password-protected (${
        error instanceof Error ? error.message : "invalid ZIP archive"
      }).`
    );
  }

  const slidePattern = /^ppt\/slides\/slide(\d+)\.xml$/i;
  const slideEntries: SlideEntry[] = [];

  zip.forEach((relativePath, zipObj) => {
    if (zipObj.dir) return;
    const match = slidePattern.exec(relativePath);
    if (match?.[1]) {
      const slideNumber = Number.parseInt(match[1], 10);
      if (Number.isFinite(slideNumber)) {
        slideEntries.push({ slideNumber, zipPath: relativePath });
      }
    }
  });

  if (slideEntries.length === 0) {
    throw new Error(
      "No PowerPoint slides were found inside this .pptx file. Please check that the presentation is valid."
    );
  }

  // Strictly numerical sort (1, 2, ..., 10) — never lexicographical.
  slideEntries.sort((a, b) => a.slideNumber - b.slideNumber);

  const formattedSlides: string[] = [];
  let notesSlideCount = 0;

  for (const entry of slideEntries) {
    const slideFile = zip.file(entry.zipPath);
    if (!slideFile) continue;

    let slideText = "";
    try {
      const slideXml = await slideFile.async("string");
      slideText = await extractTextFromSlideXml(slideXml);
    } catch {
      slideText = "";
    }

    let notesText = "";
    const notesPath = await resolveNotesSlidePath(zip, entry.slideNumber);
    if (notesPath) {
      const notesFile = zip.file(notesPath);
      if (notesFile) {
        try {
          const notesXml = await notesFile.async("string");
          const rawNotes = await extractTextFromSlideXml(notesXml);
          // PowerPoint notes slides often include the bare slide number token at the end.
          const cleanedNotes = rawNotes
            .split("\n")
            .filter((line) => line.trim() !== String(entry.slideNumber))
            .join("\n")
            .trim();
          if (cleanedNotes.length > 0) {
            notesText = cleanedNotes;
            notesSlideCount += 1;
          }
        } catch {
          notesText = "";
        }
      }
    }

    if (!slideText && !notesText) {
      continue;
    }

    const blockLines = [`=== Slide ${entry.slideNumber} ===`];
    if (slideText) {
      blockLines.push(slideText);
    }
    if (notesText) {
      blockLines.push(`[Speaker Notes]: ${notesText}`);
    }
    formattedSlides.push(blockLines.join("\n"));
  }

  const combinedText = formattedSlides.join("\n\n").trim();
  const meaningfulChars = combinedText.replace(/\s+/g, "").length;

  if (meaningfulChars < 20) {
    throw new Error(
      "No readable text was found across the slides in this presentation. If your slides contain only rasterized images, export the deck as a PDF so AI OCR can extract the content."
    );
  }

  return {
    text: combinedText,
    slideCount: slideEntries.length,
    notesSlideCount,
  };
}
