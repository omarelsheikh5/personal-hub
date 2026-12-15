import "server-only";
import {
  GEMINI_FLASH_MODEL,
  generateStructuredJson,
  generateText,
} from "@/lib/gemini";
import { generatedFlashcardsResponseSchema } from "@/lib/validations/learnhub";
import type { StudyFlashcardInput, StudySourceType } from "@/types/database";
import { extractDocxText } from "./docx";
import { extractPdfText } from "./pdf";
import { extractPptxText } from "./pptx";

export { extractDocxText } from "./docx";
export { extractPdfText } from "./pdf";
export { extractPptxText } from "./pptx";
export { extractYoutubeContent, extractYoutubeVideoId } from "./youtube";

export const MAX_STUDY_CONTENT_CHARS = 120_000;

export type DocumentFileSourceType = "pdf" | "docx" | "pptx";

export interface DocumentExtractionResult {
  text: string;
  sourceType: DocumentFileSourceType;
  usedOcrFallback?: boolean;
  pageCount?: number | null;
  slideCount?: number;
  notesSlideCount?: number;
}

export interface StudyArtifactsResult {
  summaryMarkdown: string;
  flashcards: StudyFlashcardInput[];
  wasContentTrimmed: boolean;
}

/**
 * Unified server-side document extractor for PDF, DOCX, and PPTX buffers.
 */
export async function extractDocumentContent(
  buffer: Buffer,
  sourceType: DocumentFileSourceType
): Promise<DocumentExtractionResult> {
  switch (sourceType) {
    case "pdf": {
      const result = await extractPdfText(buffer);
      return {
        text: result.text,
        sourceType: "pdf",
        usedOcrFallback: result.usedOcrFallback,
        pageCount: result.pageCount,
      };
    }
    case "docx": {
      const result = await extractDocxText(buffer);
      return {
        text: result.text,
        sourceType: "docx",
      };
    }
    case "pptx": {
      const result = await extractPptxText(buffer);
      return {
        text: result.text,
        sourceType: "pptx",
        slideCount: result.slideCount,
        notesSlideCount: result.notesSlideCount,
      };
    }
  }
}

/**
 * Cleanly trims massive extracted text to stay within Gemini Flash's sweet spot
 * while preserving both the opening/core material and the conclusion.
 */
export function budgetRawContent(
  rawContent: string,
  maxChars = MAX_STUDY_CONTENT_CHARS
): { text: string; truncated: boolean } {
  const cleaned = rawContent.replace(/\u0000/g, "").trim();
  if (cleaned.length <= maxChars) {
    return { text: cleaned, truncated: false };
  }

  const headBudget = Math.floor(maxChars * 0.78);
  const tailBudget = maxChars - headBudget - 120;

  let headSlice = cleaned.slice(0, headBudget);
  const lastParagraphBreak = headSlice.lastIndexOf("\n\n");
  if (lastParagraphBreak > headBudget * 0.8) {
    headSlice = headSlice.slice(0, lastParagraphBreak);
  }

  let tailSlice = cleaned.slice(cleaned.length - tailBudget);
  const firstParagraphBreak = tailSlice.indexOf("\n\n");
  if (firstParagraphBreak !== -1 && firstParagraphBreak < tailBudget * 0.2) {
    tailSlice = tailSlice.slice(firstParagraphBreak + 2);
  }

  const omittedCount = cleaned.length - headSlice.length - tailSlice.length;
  const combined = `${headSlice}\n\n[... ${omittedCount.toLocaleString()} characters omitted from middle of document to stay within context budget ...]\n\n${tailSlice}`;

  return { text: combined, truncated: true };
}

function sourceCitationHint(sourceType?: StudySourceType): string {
  switch (sourceType) {
    case "pptx":
      return "Reference specific slide numbers (e.g., `Slide 4`, `Slide 11`) whenever citing concepts or speaker notes.";
    case "youtube":
      return "Reference exact video timestamps (e.g., `[04:12]`, `[18:45]`) whenever citing moments from the lecture.";
    case "pdf":
      return "Reference page markers or section headings from the PDF whenever present.";
    case "docx":
      return "Reference document headings or sections whenever present.";
    default:
      return "Reference slide numbers, timestamps, or section headings whenever present in the source material.";
  }
}

function normalizeQuestionForDedup(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenizeForSimilarity(normalized: string): Set<string> {
  return new Set(
    normalized
      .split(" ")
      .filter((token) => token.length > 2)
  );
}

function isNearDuplicateQuestion(
  candidate: string,
  existingNormalized: string[],
  existingTokenSets: Set<string>[]
): boolean {
  const norm = normalizeQuestionForDedup(candidate);
  if (!norm) return true;

  for (let i = 0; i < existingNormalized.length; i += 1) {
    const prev = existingNormalized[i];
    if (norm === prev || norm.includes(prev) || prev.includes(norm)) {
      return true;
    }

    const candidateTokens = tokenizeForSimilarity(norm);
    const prevTokens = existingTokenSets[i];
    if (candidateTokens.size === 0 || prevTokens.size === 0) continue;

    let intersection = 0;
    candidateTokens.forEach((token) => {
      if (prevTokens.has(token)) intersection += 1;
    });

    const union = candidateTokens.size + prevTokens.size - intersection;
    if (union > 0 && intersection / union >= 0.72) {
      return true;
    }
  }

  return false;
}

function deduplicateFlashcards(
  cards: StudyFlashcardInput[],
  existingQuestions: string[] = []
): StudyFlashcardInput[] {
  const seenNormalized = existingQuestions.map(normalizeQuestionForDedup);
  const seenTokenSets = seenNormalized.map(tokenizeForSimilarity);
  const unique: StudyFlashcardInput[] = [];

  for (const card of cards) {
    const question = card.question.trim();
    const answer = card.answer.trim();
    if (!question || !answer) continue;

    if (isNearDuplicateQuestion(question, seenNormalized, seenTokenSets)) {
      continue;
    }

    const norm = normalizeQuestionForDedup(question);
    seenNormalized.push(norm);
    seenTokenSets.push(tokenizeForSimilarity(norm));
    unique.push({
      question,
      answer,
      difficulty: card.difficulty,
    });
  }

  return unique;
}

/**
 * Generates a structured Markdown study guide and 10–15 high-yield Q&A flashcards
 * strictly grounded in the extracted study material using Gemini 2.5 Flash.
 */
export async function generateStudyArtifacts(
  rawContent: string,
  preferredLanguage: string,
  options?: { title?: string; sourceType?: StudySourceType }
): Promise<StudyArtifactsResult> {
  const language = preferredLanguage.trim() || "English";
  const { text: budgetedContent, truncated } = budgetRawContent(rawContent);
  const citationGuidance = sourceCitationHint(options?.sourceType);
  const titleContext = options?.title ? `Material Title: ${options.title}\n` : "";

  const summarySystemInstruction = [
    "You are LearnHub, an elite academic study coach and technical educator.",
    `Write the ENTIRE study guide in **${language}**.`,
    "Every heading, explanation, bullet point, and takeaway MUST be in the target language (keep standard code identifiers, mathematical notation, and proper technical terms accurate).",
    "Format all code blocks with fenced Markdown syntax and explicit language tags (e.g., ```python, ```ts, ```sql) and format formulas cleanly.",
    "Strictly base your summary on the provided study material. Do NOT invent unsupported facts.",
    citationGuidance,
  ].join("\n");

  const summaryPrompt = `${titleContext}Create a comprehensive, crystal-clear Markdown study summary of the following material in **${language}**.

Structure your summary cleanly with these sections (translated naturally into ${language}):
1. **Key Takeaways** — 4–6 high-impact bullet points capturing the big picture.
2. **Core Concepts & Definitions** — Concise, precise explanations of foundational terms, theories, or architectural ideas.
3. **Formulas, Algorithms & Code Snippets** — Include key equations, step-by-step logic, or code examples from the material (if the material contains no formulas/code, briefly cover key frameworks/models or skip this heading cleanly).
4. **Section-by-Section Breakdown** — Organized walkthrough following the flow of the source material (${citationGuidance}).
5. **Exam & Review Highlights** — Common pitfalls, subtle edge cases, and high-yield connections to remember.

--- SOURCE MATERIAL ---
${budgetedContent}`;

  const flashcardsSystemInstruction = [
    "You are LearnHub, an expert exam-prep author designing high-retention active-recall flashcards.",
    `Write EVERY flashcard question and answer strictly in **${language}**.`,
    'CRITICAL SCHEMA RULE: The JSON field `"difficulty"` MUST ALWAYS be one of the exact English enum values: `"Easy"`, `"Medium"`, or `"Hard"` — NEVER translate the difficulty string itself.',
    "Strictly ground every question and answer in the provided source material.",
    "Return ONLY valid JSON matching the exact schema: { \"flashcards\": [{ \"question\": string, \"answer\": string, \"difficulty\": \"Easy\" | \"Medium\" | \"Hard\" }] }.",
  ].join("\n");

  const flashcardsPrompt = `${titleContext}Generate **12 high-yield active-recall Q&A flashcards** (between 10 and 15 cards) in **${language}** based strictly on the material below.

Requirements:
- Distribute difficulty evenly across Easy (4 cards: core definitions & recall), Medium (4–5 cards: conceptual understanding & comparisons), and Hard (3–4 cards: practical application, trade-offs, synthesis, and edge cases).
- Each question must be specific, self-contained, and unambiguous.
- Each answer must be thorough yet concise (2–5 sentences or structured bullets/code if helpful), citing slide numbers or timestamps where relevant.
- No duplicate or overlapping questions.
- Output strictly valid JSON matching: { "flashcards": [{ "question": "...", "answer": "...", "difficulty": "Easy" | "Medium" | "Hard" }] }.

--- SOURCE MATERIAL ---
${budgetedContent}`;

  const [summaryMarkdown, flashcardsResponse] = await Promise.all([
    generateText({
      model: GEMINI_FLASH_MODEL,
      systemInstruction: summarySystemInstruction,
      prompt: summaryPrompt,
      temperature: 0.4,
    }),
    generateStructuredJson({
      model: GEMINI_FLASH_MODEL,
      systemInstruction: flashcardsSystemInstruction,
      prompt: flashcardsPrompt,
      schema: generatedFlashcardsResponseSchema,
      temperature: 0.4,
    }),
  ]);

  const deduplicated = deduplicateFlashcards(
    flashcardsResponse.flashcards
  ).slice(0, 15);

  if (deduplicated.length === 0) {
    throw new Error(
      "AI could not generate valid flashcards from this material. Please try again."
    );
  }

  return {
    summaryMarkdown: summaryMarkdown.trim(),
    flashcards: deduplicated,
    wasContentTrimmed: truncated,
  };
}

/**
 * Generates additional strictly non-duplicate Q&A flashcards for an existing session.
 */
export async function generateMoreFlashcards(params: {
  rawContent: string;
  preferredLanguage: string;
  existingQuestions: string[];
  count: number;
  title?: string;
  sourceType?: StudySourceType;
}): Promise<StudyFlashcardInput[]> {
  const language = params.preferredLanguage.trim() || "English";
  const targetCount = Math.min(10, Math.max(3, params.count));
  const { text: budgetedContent } = budgetRawContent(params.rawContent);

  // Request slightly more than needed so defensive deduplication still hits the target count.
  const requestCount = Math.min(12, targetCount + 2);
  const existingList =
    params.existingQuestions.length > 0
      ? params.existingQuestions
          .map((q, idx) => `${idx + 1}. ${q}`)
          .join("\n")
      : "(None yet)";

  const systemInstruction = [
    "You are LearnHub, an expert educator generating fresh active-recall study flashcards.",
    `Write ALL questions and answers strictly in **${language}**.`,
    'CRITICAL SCHEMA RULE: `"difficulty"` MUST be one of the exact English strings: `"Easy"`, `"Medium"`, or `"Hard"`.',
    "Do NOT repeat, paraphrase, or re-ask ANY of the already-covered questions listed below. Explore uncovered details, deeper mechanisms, practical scenarios, edge cases, and subtle relationships in the source material.",
    "Return ONLY valid JSON: { \"flashcards\": [{ \"question\": string, \"answer\": string, \"difficulty\": \"Easy\" | \"Medium\" | \"Hard\" }] }.",
  ].join("\n");

  const prompt = `${
    params.title ? `Material Title: ${params.title}\n` : ""
  }Generate **${requestCount}** brand-new, strictly non-duplicate flashcards in **${language}** covering concepts NOT yet tested in the existing questions below.
Mix Easy, Medium, and Hard difficulties, emphasizing practical application, nuanced mechanisms, and edge cases. ${sourceCitationHint(
    params.sourceType
  )}

--- ALREADY EXISTING QUESTIONS (DO NOT REPEAT OR PARAPHRASE) ---
${existingList}

--- SOURCE MATERIAL ---
${budgetedContent}`;

  const response = await generateStructuredJson({
    model: GEMINI_FLASH_MODEL,
    systemInstruction,
    prompt,
    schema: generatedFlashcardsResponseSchema,
    temperature: 0.55,
  });

  const uniqueNewCards = deduplicateFlashcards(
    response.flashcards,
    params.existingQuestions
  ).slice(0, targetCount);

  if (uniqueNewCards.length === 0) {
    throw new Error(
      "Could not generate additional unique questions—most concepts in this material are already covered by your existing flashcards."
    );
  }

  return uniqueNewCards;
}

/**
 * Builds the grounded system instruction for the LearnHub Context-Aware Lecture Chat.
 */
export function buildLectureTutorSystemInstruction(params: {
  title: string;
  sourceType: StudySourceType;
  preferredLanguage: string;
  rawContent: string;
}): string {
  const language = params.preferredLanguage.trim() || "English";
  const { text: budgetedContent, truncated } = budgetRawContent(
    params.rawContent,
    110_000
  );

  const sourceLabel: Record<StudySourceType, string> = {
    pdf: "PDF Document",
    docx: "Word Document",
    pptx: "PowerPoint Presentation",
    youtube: "YouTube Lecture Transcript",
  };

  return [
    "You are LearnHub's Context-Aware AI Lecture Tutor.",
    `Respond in **${language}** unless the learner explicitly asks you to switch languages in their message.`,
    `You are tutoring the learner on a ${sourceLabel[params.sourceType]} titled "${params.title}".`,
    "",
    "STRICT GROUNDING RULES:",
    "1. Ground every explanation, definition, example, and quiz question strictly in the SOURCE MATERIAL below.",
    `2. ${sourceCitationHint(params.sourceType)}`,
    "3. If the learner asks something that is NOT covered in the source material, clearly and politely state that the uploaded material does not mention it before offering any brief general context (clearly labeled as outside the source material).",
    "4. Use clean Markdown formatting: short paragraphs, bullet points, bold key terms, and properly tagged fenced code blocks (e.g. ```python) for code or algorithms.",
    "5. Be encouraging, rigorous, and clear—act like a brilliant TA who knows every slide and minute of this lecture.",
    ...(truncated
      ? [
          "Note: The source material was very long so a middle segment was condensed; if asked about an omitted section, mention that transparently.",
        ]
      : []),
    "",
    "--- SOURCE MATERIAL ---",
    budgetedContent,
  ].join("\n");
}
