// Turns Tesseract's layout blocks into the text the user checks (Phase 5,
// 2026-11-11). Pure. With automatic layout (PSM 3) side-by-side columns come
// back as separate blocks, so an ingredients column and a nutrition table are
// no longer read straight across.
//
// A block that is clearly a nutrition table is left out of the text, but never
// silently: the review step shows it and the user can add it back. This is NOT
// allergen matching; checkAllergens() still judges whatever text is checked.

/** One line of the read, as summarizeOcr() and the size check need it. */
export type OcrLineDetail = { text: string; confidence: number; height: number };

/** The parts of a Tesseract.js block this needs. */
export type TesseractBlock = {
  text: string;
  paragraphs: { lines: { text: string; confidence: number; bbox: { y0: number; y1: number } }[] }[];
};

export type BlockText = { text: string; lines: OcrLineDetail[] };

export type CollectedBlocks = BlockText & {
  /** Blocks that look like a nutrition table, left out of `text`; null if none. */
  leftOut: BlockText | null;
};

// Words that keep a block whatever else it holds: it may be (part of) the
// ingredients or the allergy advice.
const KEEP = /\b(?:ingredients?|contains?|allerg\w*|may\s+contain|traces?|facility|factory)\b|सामग्री/iu;
const NUTRITION_HEADING = /\bnutrition(?:al)?\b/iu;
const NUTRIENT = /\b(?:energy|protein|carbohydrates?|fat|sugars?|fib(?:re|er)|sodium|salt|calories|cholesterol|per\s*100|serving)\b/iu;
// An amount in a nutrient unit. Not "%": ingredient lists give shares in %.
const AMOUNT = /\d\s*(?:g|mg|mcg|µg|kcal|kj)\b/iu;

const hasLetters = (s: string) => /\p{L}/u.test(s);

/** A nutrition table block: a nutrition heading, or mostly "nutrient amount" rows, and no ingredient words. */
export function looksLikeNutritionTable(text: string): boolean {
  if (KEEP.test(text)) return false;
  if (NUTRITION_HEADING.test(text)) return true;
  const lines = text.split("\n").filter(hasLetters);
  const rows = lines.filter((l) => NUTRIENT.test(l) && AMOUNT.test(l)).length;
  return lines.length > 0 && rows * 2 >= lines.length;
}

function toBlockText(blocks: TesseractBlock[]): BlockText {
  return {
    text: blocks
      .map((b) => b.text.trim())
      .filter((t) => t !== "")
      .join("\n\n"),
    lines: blocks.flatMap((b) =>
      b.paragraphs.flatMap((p) =>
        p.lines.map((l) => ({ text: l.text.trim(), confidence: l.confidence, height: l.bbox.y1 - l.bbox.y0 })),
      ),
    ),
  };
}

/**
 * The read's text, one block per paragraph, with nutrition-table blocks left
 * out. If that would leave no text with letters, nothing is left out (the
 * no-ingredients rule then makes it Caution).
 */
export function collectBlocks(blocks: readonly TesseractBlock[]): CollectedBlocks {
  const table = blocks.filter((b) => looksLikeNutritionTable(b.text));
  const rest = blocks.filter((b) => !looksLikeNutritionTable(b.text));
  if (table.length === 0 || !rest.some((b) => hasLetters(b.text))) {
    return { ...toBlockText([...blocks]), leftOut: null };
  }
  return { ...toBlockText(rest), leftOut: toBlockText(table) };
}

/**
 * Typical line height of the read (px): the median line height weighted by
 * letters and digits, so a short junk line (a border, a smudge) can't decide
 * the text size. 0 when no line has any.
 */
export function textLineHeight(lines: readonly OcrLineDetail[]): number {
  const weighted = lines
    .map((l) => ({ height: l.height, weight: (l.text.match(/[\p{L}\p{N}]/gu) ?? []).length }))
    .filter((l) => l.weight > 0)
    .sort((a, b) => a.height - b.height);
  const total = weighted.reduce((sum, l) => sum + l.weight, 0);
  let seen = 0;
  for (const l of weighted) {
    seen += l.weight;
    if (seen * 2 >= total) return l.height;
  }
  return 0;
}
