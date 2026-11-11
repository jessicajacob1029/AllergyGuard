import { describe, expect, it } from "vitest";
import { checkAllergens, type CheckAllergen, type CheckOptions } from "@/lib/allergen/check";
import unsafeCheckCalls from "./__fixtures__/unsafe-check-calls.json";
import { collectBlocks, looksLikeNutritionTable, textLineHeight, type TesseractBlock } from "./blocks";
import { checkLabelText } from "./check-label";
import { prepareOcrText } from "./prepare-text";

/** A Tesseract block, one line per text line, all 21 px tall and confidence 90. */
const block = (text: string, height = 21, confidence = 90): TesseractBlock => ({
  text: `${text}\n`,
  paragraphs: [
    { lines: text.split("\n").map((t) => ({ text: `${t}\n`, confidence, bbox: { y0: 0, y1: height } })) },
  ],
});

// Real PSM 3 blocks of the two-column test label (ingredients left, table right), 2026-11-11.
const INGREDIENTS =
  "INGREDIENTS: Refined Wheat\nFlour (Maida) 58.3%, Sugar,\nEdible Vegetable Oil (Palm),\nMilk Solids (2%), Invert\n\n" +
  "Sugar Syrup, Raising Agents\n(503(ii), 500(ii)), lodised\n\nSalt, Emulsifier (322).\nCONTAINS WHEAT AND MILK.\nMay contain traces of nuts.";
const TABLE_HEADING = "NUTRITIONAL INFORMATION";
const TABLE_ROWS =
  "Per 100 g (approx.)\nEnergy 480 kcal\nProtein 6.8 g\nCarbohydrate 70.2 g\nTotal Sugars 24.5 g\nTotal Fat 19.1 g\nSaturated Fat 9.2 g\nSodium 310 mg";

describe("looksLikeNutritionTable", () => {
  it.each([
    ["the heading on its own", TABLE_HEADING],
    ["'Nutrition Facts'", "Nutrition Facts"],
    ["rows of nutrient amounts", TABLE_ROWS],
    ["real corn chips row", "173 CAL('RIES 8.8g FAT"],
    ["rows with a little junk", "Fibre llg 43g\nProtein 1.5g 6.1\nsalt 0.35g(6%%) 1.4\nCart irats 12.98 51.5¢"],
  ])("yes: %s", (_name, text) => expect(looksLikeNutritionTable(text)).toBe(true));

  it.each([
    ["an ingredients list", INGREDIENTS],
    ["ingredients with shares in %", "Wheat flour 58%\nSugar 20%\nMilk solids 5%"],
    ["a heading-less list", "Sugar, salt, milk powder"],
    ["the allergy box", "Allergy Advice\nMade in a factory that also handles:\nMilk, Wheat"],
    ["a table that also says Contains", "Nutrition per 100 g\nEnergy 480 kcal\nContains: milk"],
    ["a table with allergen advice", "Energy 480 kcal\nProtein 6 g\nAllergens: milk, soya"],
    ["a table with may contain", "Energy 480 kcal\nMay contain peanuts"],
    ["Walkers: table rows and ingredients in one block", "Protein 1.5g 6.1g\nSalt 0.35g 1.4g\nIngredients: Potatoes, Salt.\nMilk, Wheat"],
    ["salt and sugar without amounts", "Sugar\nSalt\nMilk"],
    ["junk", "== ~~"],
  ])("no: %s", (_name, text) => expect(looksLikeNutritionTable(text)).toBe(false));
});

describe("collectBlocks", () => {
  it("two columns: keeps the ingredients column, leaves out the table (heading and rows)", () => {
    const r = collectBlocks([block(INGREDIENTS), block(TABLE_HEADING, 16), block(TABLE_ROWS)]);
    expect(r.text).toBe(INGREDIENTS);
    expect(r.text).not.toContain("NUTRITIONAL");
    expect(r.leftOut?.text).toBe(`${TABLE_HEADING}\n\n${TABLE_ROWS}`);
    expect(r.lines.map((l) => l.text)).toContain("INGREDIENTS: Refined Wheat");
    expect(r.lines.some((l) => l.text.startsWith("Energy"))).toBe(false);
    expect(r.leftOut?.lines.map((l) => l.text)).toContain("Energy 480 kcal");
  });

  it("separate blocks are separate paragraphs, so columns never share a line", () => {
    const r = collectBlocks([block("Ingredients: Sugar, salt"), block("Allergy advice: contains milk")]);
    expect(r.text).toBe("Ingredients: Sugar, salt\n\nAllergy advice: contains milk");
    expect(r.leftOut).toBeNull();
  });

  it("a photo of only a nutrition table keeps it all (then 'no ingredients list' makes it Caution)", () => {
    const r = collectBlocks([block(TABLE_HEADING), block(TABLE_ROWS), block("== ~~")]);
    expect(r.leftOut).toBeNull();
    expect(r.text).toContain("Energy 480 kcal");
    expect(checkLabelText({ source: "photo", text: prepareOcrText(r.text), ocrText: r.text, ocrConfidence: 90, textChecked: true }, [
      { kind: "predefined", code: "milk" },
    ]).verdict).toBe("caution");
  });

  it("line heights and confidences come through for the summary and the size check", () => {
    const r = collectBlocks([block("Ingredients: Sugar", 30, 77)]);
    expect(r.lines).toEqual([{ text: "Ingredients: Sugar", confidence: 77, height: 30 }]);
  });

  it("no blocks: no text", () => expect(collectBlocks([])).toEqual({ text: "", lines: [], leftOut: null }));
});

describe("textLineHeight: the text's size, not a junk line's", () => {
  const line = (text: string, height: number) => ({ text, confidence: 50, height });

  it("3–4 px text read doubled (real, PSM 3): the 33 px junk line can't decide it", () => {
    expect(
      textLineHeight([line("CAEDENTE Reed asi fea uni, eg ace vous Baie i wi 45), Fe a1 es", 11), line("Epis igre ment rr rr ==", 33)]),
    ).toBe(11);
  });

  it("ignores lines with no letters or digits", () => {
    expect(textLineHeight([line("Ingredients: Sugar, salt", 24), line("== ~~ |", 70)])).toBe(24);
  });

  it("equal lines: their height", () => expect(textLineHeight([line("abc", 20), line("def", 20), line("ghi", 22)])).toBe(20));
  it("nothing to measure: 0", () => {
    expect(textLineHeight([])).toBe(0);
    expect(textLineHeight([line("==", 40)])).toBe(0);
  });
});

// Never weaker: leaving out table blocks must never lose an allergen. Every
// recorded Unsafe text, with each of its lines as a separate block (the most a
// layout could split it) and a nutrition table beside it, stays Unsafe with the
// same allergens through the photo path.
describe("never weaker: the Unsafe corpus through collectBlocks", () => {
  type RecordedCall = { text: string | null; allergens: CheckAllergen[]; options: CheckOptions };
  const textOnly = (unsafeCheckCalls as RecordedCall[]).filter(
    (c): c is RecordedCall & { text: string } =>
      typeof c.text === "string" && c.text.trim() !== "" && checkAllergens(c.text, c.allergens).verdict === "unsafe",
  );
  const contains = (r: ReturnType<typeof checkAllergens>) =>
    [...new Set(r.matches.filter((m) => m.kind === "contains").map((m) => m.allergen))].sort();

  it("has cases to check", () => expect(textOnly.length).toBeGreaterThan(20));

  it.each([
    ["one block, table after", (t: string) => [block(t), block(TABLE_HEADING), block(TABLE_ROWS)]],
    ["table first, one block", (t: string) => [block(TABLE_HEADING), block(TABLE_ROWS), block(t)]],
    ["every line its own block, table between", (t: string) => [block(TABLE_ROWS), ...t.split("\n").map((l) => block(l)), block(TABLE_HEADING)]],
  ] as [string, (t: string) => TesseractBlock[]][])("%s", (_name, layout) => {
    for (const c of textOnly) {
      const read = collectBlocks(layout(c.text));
      const r = checkLabelText(
        { source: "photo", text: prepareOcrText(read.text), ocrText: read.text, ocrConfidence: 99, textChecked: true },
        c.allergens,
      );
      expect(r.verdict, c.text).toBe("unsafe");
      expect(contains(r), c.text).toEqual(contains(checkAllergens(c.text, c.allergens)));
    }
  });
});
