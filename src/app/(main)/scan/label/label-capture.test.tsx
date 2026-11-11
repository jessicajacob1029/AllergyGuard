// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CROP, TextTooSmallError, WHOLE_PHOTO } from "@/lib/ocr/crop";
import type { OcrLine } from "@/lib/ocr/summary";

const checkLabel = vi.hoisted(() => vi.fn());
const readLabelPhoto = vi.hoisted(() => vi.fn());
vi.mock("./actions", () => ({ checkLabel }));
vi.mock("@/lib/ocr/run-ocr", () => ({ readLabelPhoto }));

import { SAVE_FAILED } from "@/lib/ocr/check-label";
import { CROP_TIP, LabelCapture, PASTE_TIP, TEXT_CHECKED_LABEL, TEXT_TOO_SMALL } from "./label-capture";

/** What the review step needs. */
type FakeOcr = { text: string; lines: (OcrLine & { height?: number })[]; leftOut?: { text: string; lines: (OcrLine & { height: number })[] } | null };

const CLEAR: FakeOcr = {
  text: "INGREDIENTS: Sugar, cocoa butter,\nmilk powder. May contain traces of\npeanuts. |",
  lines: [
    { text: "INGREDIENTS: Sugar, cocoa butter,", confidence: 95 },
    { text: "milk powder. May contain traces of", confidence: 93 },
    { text: "peanuts. |", confidence: 96 },
  ],
};
const CLEAR_PREPARED = "INGREDIENTS: Sugar, cocoa butter, milk powder. May contain traces of peanuts.";
const BILINGUAL: FakeOcr = {
  text: "HAART: TE, FT AT, LF q13eY\nINGREDIENTS: Wheat flour, sugar",
  lines: [
    { text: "HAART: TE, FT AT, LF q13eY", confidence: 25 },
    { text: "INGREDIENTS: Wheat flour, sugar", confidence: 96 },
  ],
};

const photo = () => new File(["fake jpeg bytes"], "label.jpg", { type: "image/jpeg" });

beforeEach(() => {
  checkLabel.mockReset();
  readLabelPhoto.mockReset();
  URL.createObjectURL = vi.fn(() => "blob:local-preview");
  URL.revokeObjectURL = vi.fn();
});
afterEach(cleanup);

const textBox = () => screen.getByRole("textbox") as HTMLTextAreaElement;
const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;

/** Takes a photo; the crop step shows. */
async function toCrop() {
  const user = userEvent.setup();
  render(<LabelCapture />);
  await user.upload(screen.getByTestId("camera-input"), photo());
  await screen.findByTestId("crop-box");
  return user;
}

/** Takes a photo and reads the default box; the review step shows. */
async function toReview(out: FakeOcr) {
  readLabelPhoto.mockResolvedValueOnce(out);
  const user = await toCrop();
  await user.click(button("Read this part"));
  await screen.findByLabelText("Text read from your photo");
  return user;
}

describe("LabelCapture: start screen", () => {
  it("shows the tips, the privacy note, both photo buttons and Paste text with its tip", () => {
    render(<LabelCapture />);
    expect(screen.getByText(/Good light/)).toBeTruthy();
    expect(screen.getByText(/Hold the label flat/)).toBeTruthy();
    expect(screen.getByText(/drag a box around just the ingredients/)).toBeTruthy();
    expect(screen.getByText(/Hindi can't be read yet/)).toBeTruthy();
    expect(screen.getByText(/Photo stays on your phone/)).toBeTruthy();
    expect(screen.getByText(/never uploaded or saved/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /Scan a barcode instead/ }).getAttribute("href")).toBe("/scan");
    expect(button(/Take photo/)).toBeTruthy();
    expect(button("Choose from photos")).toBeTruthy();
    expect(button(/Paste text instead/)).toBeTruthy();
    expect(screen.getByText(PASTE_TIP)).toBeTruthy();
    expect(PASTE_TIP).toBe("On iPhone, open the photo, press and hold the text, then Copy.");
    expect(screen.getByTestId("camera-input").getAttribute("capture")).toBe("environment");
  });

  it("disables photo and paste while offline", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    render(<LabelCapture />);
    expect(screen.getByText(/You're offline/)).toBeTruthy();
    expect(button(/Take photo/).disabled).toBe(true);
    expect(button(/Paste text instead/).disabled).toBe(true);
    onLine.mockRestore();
  });
});

describe("LabelCapture: crop step", () => {
  it("shows the photo with a box before reading anything", async () => {
    await toCrop();
    expect(screen.getByText(/Drag the box around just the ingredients list/)).toBeTruthy();
    expect(screen.getByAltText("Your label photo").getAttribute("src")).toBe("blob:local-preview");
    expect(readLabelPhoto).not.toHaveBeenCalled();
  });

  it("Read this part reads only the box, sharpened, not boosted", async () => {
    await toReview(CLEAR);
    expect(readLabelPhoto.mock.calls[0][3]).toEqual({ crop: DEFAULT_CROP, boost: false });
  });

  it("the arrow keys move the box", async () => {
    readLabelPhoto.mockResolvedValueOnce(CLEAR);
    const user = await toCrop();
    screen.getByTestId("crop-box").focus();
    await user.keyboard("{ArrowRight}");
    await user.click(button("Read this part"));
    const crop = readLabelPhoto.mock.calls[0][3].crop;
    expect(crop.x).toBeCloseTo(DEFAULT_CROP.x + 0.02, 6);
    expect(crop.y).toBeCloseTo(DEFAULT_CROP.y, 6);
  });

  it("Use whole photo reads everything", async () => {
    readLabelPhoto.mockResolvedValueOnce(CLEAR);
    const user = await toCrop();
    await user.click(button("Use whole photo"));
    await screen.findByLabelText("Text read from your photo");
    expect(readLabelPhoto.mock.calls[0][3].crop).toEqual(WHOLE_PHOTO);
  });
});

describe("LabelCapture: review", () => {
  it("shows the text tidied (stray | removed) and wrapped lines joined, ready to edit", async () => {
    await toReview(CLEAR);
    expect(textBox().value).toBe(CLEAR_PREPARED);
    expect(screen.queryByText(/weren't read clearly/)).toBeNull();
  });

  it("sends only the source, the text, the OCR text, the confidence and the tick: never the photo", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = await toReview(CLEAR);
    await user.click(button("Check ingredients"));
    expect(checkLabel).toHaveBeenCalledTimes(1);
    const [arg, ...rest] = checkLabel.mock.calls[0];
    expect(rest).toEqual([]);
    expect(Object.keys(arg).sort()).toEqual(["ocrConfidence", "ocrText", "source", "text", "textChecked"]);
    expect(arg).toEqual({ source: "photo", text: CLEAR_PREPARED, ocrText: CLEAR.text, ocrConfidence: 93, textChecked: false });
  });

  it("checks the edited text", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = await toReview(CLEAR);
    await user.clear(textBox());
    await user.type(textBox(), "Sugar, whey");
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toMatchObject({ text: "Sugar, whey", ocrConfidence: 93 });
  });

  it("low confidence: a plain message, the unclear lines, and the low confidence is still sent after edits", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = await toReview(BILINGUAL);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("weren't read clearly");
    expect(alert.textContent).toContain("Hindi");
    expect(alert.textContent).toContain("Unless you tick the box under the text, your result will be Caution, not Safe.");
    expect(alert.textContent).toContain("“HAART: TE, FT AT, LF q13eY”");
    await user.clear(textBox());
    await user.type(textBox(), "INGREDIENTS: Wheat flour, sugar");
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toMatchObject({ ocrConfidence: 25, textChecked: false });
  });

  it("no text found: says so and won't check an empty box", async () => {
    await toReview({ text: "", lines: [] });
    expect(screen.getByRole("alert").textContent).toContain("couldn't find any text");
    expect(button("Check ingredients").disabled).toBe(true);
  });

  it("a save failure says what to do, next to the button, and keeps the edited text for a retry", async () => {
    checkLabel.mockResolvedValueOnce({ error: SAVE_FAILED }).mockResolvedValueOnce(undefined);
    const user = await toReview(CLEAR);
    fireEvent.change(textBox(), { target: { value: "Ingredients: Sugar, cocoa butter, whey" } });
    await user.click(button("Check ingredients"));
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe(
      "We couldn't save your result. Your text is still here: check your connection, then tap Check ingredients again.",
    );
    // Shown right above the Check button, where the user is.
    expect(alert.nextElementSibling).toBe(button("Check ingredients"));
    expect(textBox().value).toBe("Ingredients: Sugar, cocoa butter, whey");
    await user.click(button("Check ingredients"));
    expect(checkLabel).toHaveBeenCalledTimes(2);
    expect(checkLabel.mock.calls[1][0]).toMatchObject({ text: "Ingredients: Sugar, cocoa butter, whey" });
  });

  it("a check that never reaches the server (network down) keeps the text too", async () => {
    checkLabel.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = await toReview(CLEAR);
    fireEvent.change(textBox(), { target: { value: "Ingredients: Sugar, salt, milk" } });
    await user.click(button("Check ingredients"));
    expect((await screen.findByRole("alert")).textContent).toBe(SAVE_FAILED);
    expect(textBox().value).toBe("Ingredients: Sugar, salt, milk");
    expect(button("Check ingredients").disabled).toBe(false);
    errorLog.mockRestore();
  });

  it("pasted text is kept after a save failure as well", async () => {
    checkLabel.mockResolvedValueOnce({ error: SAVE_FAILED });
    const user = userEvent.setup();
    render(<LabelCapture />);
    await user.click(button(/Paste text instead/));
    fireEvent.change(textBox(), { target: { value: "Sugar, cocoa butter, salt" } });
    await user.click(button("Check ingredients"));
    expect((await screen.findByRole("alert")).textContent).toBe(SAVE_FAILED);
    expect(textBox().value).toBe("Sugar, cocoa butter, salt");
  });

  it("Adjust the box goes back to the crop step with the same photo", async () => {
    const user = await toReview(CLEAR);
    await user.click(button("Adjust the box"));
    expect(screen.getByTestId("crop-box")).toBeTruthy();
  });

  it("Boost reads the same box again with the threshold step, then hides itself", async () => {
    const user = await toReview(CLEAR);
    readLabelPhoto.mockResolvedValueOnce({ text: "Sugar, cocoa", lines: [{ text: "Sugar, cocoa", confidence: 80 }] });
    await user.click(button(/Boost faded or shiny text/));
    await waitFor(() => expect(textBox().value).toBe("Sugar, cocoa"));
    expect(readLabelPhoto.mock.calls[1][3]).toEqual({ crop: DEFAULT_CROP, boost: true });
    expect(screen.queryByRole("button", { name: /Boost/ })).toBeNull();
  });

  it("Retake photo opens the camera again; a new photo goes to the crop step", async () => {
    const user = await toReview(CLEAR);
    const camera = screen.getByTestId("camera-input") as HTMLInputElement;
    const click = vi.spyOn(camera, "click");
    await user.click(button(/Retake photo/));
    expect(click).toHaveBeenCalled();
    await user.upload(camera, photo());
    expect(await screen.findByTestId("crop-box")).toBeTruthy();
  });
});

describe("LabelCapture: reading", () => {
  it("shows progress for each read, and a failure goes back to the crop step with a message", async () => {
    let fail!: (e: Error) => void;
    readLabelPhoto.mockImplementationOnce((_photo, onProgress) => {
      onProgress({ stage: "reading", progress: 0.4, pass: 2 });
      return new Promise((_, reject) => (fail = reject));
    });
    const user = await toCrop();
    await user.click(button("Read this part"));
    expect(await screen.findByText("The text is small. Reading it again, larger… 40%")).toBeTruthy();
    fail(new Error("worker failed"));
    expect((await screen.findByRole("alert")).textContent).toContain("couldn't read this photo");
    expect(screen.getByTestId("crop-box")).toBeTruthy();
  });

  it("Cancel stops reading and goes back to the crop step", async () => {
    let signal!: AbortSignal;
    readLabelPhoto.mockImplementationOnce((_p, _o, s: AbortSignal) => {
      signal = s;
      return new Promise(() => {});
    });
    const user = await toCrop();
    await user.click(button("Read this part"));
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(signal.aborted).toBe(true);
    expect(screen.getByTestId("crop-box")).toBeTruthy();
  });
});

describe("LabelCapture: paste text instead", () => {
  it("pasted text is joined with joinOcrLines and sent as paste, with no OCR fields", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = userEvent.setup();
    render(<LabelCapture />);
    await user.click(button(/Paste text instead/));
    const box = screen.getByLabelText("Ingredients you pasted") as HTMLTextAreaElement;
    expect(screen.getByText(PASTE_TIP)).toBeTruthy();
    expect(document.activeElement).toBe(box);
    fireEvent.paste(box, { clipboardData: { getData: () => "Sugar, cocoa butter,\nmilk powder. May contain traces of\npeanuts." } });
    expect(box.value).toBe("Sugar, cocoa butter, milk powder. May contain traces of peanuts.");
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toEqual({
      source: "paste",
      text: "Sugar, cocoa butter, milk powder. May contain traces of peanuts.",
    });
    expect(readLabelPhoto).not.toHaveBeenCalled();
  });

  it("won't check an empty box, and offers a photo instead", async () => {
    const user = userEvent.setup();
    render(<LabelCapture />);
    await user.click(button(/Paste text instead/));
    expect(button("Check ingredients").disabled).toBe(true);
    await user.click(button(/Take a photo instead/));
    expect(button(/Take photo/)).toBeTruthy();
  });
});

describe("LabelCapture: 'I've compared this text with the label'", () => {
  const tick = () => screen.getByRole("checkbox", { name: TEXT_CHECKED_LABEL }) as HTMLInputElement;

  it("uses the agreed wording", () => {
    expect(TEXT_CHECKED_LABEL).toBe("I've compared this text with the label and it matches.");
  });

  it("is offered only when the photo was read with low confidence", async () => {
    await toReview(CLEAR);
    expect(screen.queryByRole("checkbox")).toBeNull();
    cleanup();
    await toReview(BILINGUAL);
    expect(tick().checked).toBe(false);
  });

  it("is sent when ticked", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = await toReview(BILINGUAL);
    await user.click(tick());
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toMatchObject({ source: "photo", ocrConfidence: 25, textChecked: true });
  });

  it("any edit to the text clears it", async () => {
    checkLabel.mockResolvedValue(undefined);
    const user = await toReview(BILINGUAL);
    await user.click(tick());
    expect(tick().checked).toBe(true);
    await user.type(textBox(), " salt");
    expect(tick().checked).toBe(false);
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toMatchObject({ textChecked: false });
  });

  it("a new read (Boost) clears it", async () => {
    const user = await toReview(BILINGUAL);
    await user.click(tick());
    readLabelPhoto.mockResolvedValueOnce(BILINGUAL);
    await user.click(button(/Boost faded or shiny text/));
    await screen.findByLabelText("Text read from your photo");
    expect(tick().checked).toBe(false);
  });

  it("can't be ticked while the box is empty", async () => {
    await toReview({ text: "", lines: [] });
    expect(tick().disabled).toBe(true);
  });
});

describe("LabelCapture: no debug panel", () => {
  it("never shows one", async () => {
    await toReview(CLEAR);
    expect(screen.queryByText(/Debug/)).toBeNull();
    expect(screen.queryByAltText(/sent to Tesseract/)).toBeNull();
  });
});

describe("LabelCapture: text too small to read (2026-11-11)", () => {
  it("shows the move-closer message instead of junk text, keeps the box, and offers Paste text", async () => {
    readLabelPhoto.mockRejectedValueOnce(new TextTooSmallError());
    const user = await toCrop();
    await user.click(button("Read this part"));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "The text is too small to read. Move closer so the ingredients fill the box, or use Paste text instead.",
    );
    expect(TEXT_TOO_SMALL).toBe(screen.getByRole("alert").textContent);
    // Still on the crop step: no text box with junk in it.
    expect(screen.getByTestId("crop-box")).toBeTruthy();
    expect(screen.queryByLabelText("Text read from your photo")).toBeNull();
    await user.click(button("Paste text instead"));
    expect(screen.getByRole("textbox")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("other read failures keep the general message and no Paste button on the crop step", async () => {
    readLabelPhoto.mockRejectedValueOnce(new Error("worker crashed"));
    const errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const user = await toCrop();
    await user.click(button("Read this part"));
    expect((await screen.findByRole("alert")).textContent).toBe("We couldn't read this photo. Try again, or take a new photo.");
    expect(screen.queryByRole("button", { name: "Paste text instead" })).toBeNull();
    errorLog.mockRestore();
  });
});

describe("LabelCapture: columns and the nutrition table (2026-11-11)", () => {
  it("the crop step says to box only the ingredients, not the nutrition table", async () => {
    await toCrop();
    expect(screen.getByText("Box only the ingredients, not the nutrition table.")).toBeTruthy();
    expect(CROP_TIP).toBe("Box only the ingredients, not the nutrition table.");
  });

  const WITH_TABLE: FakeOcr = {
    text: "INGREDIENTS: Refined Wheat Flour, Sugar,\nMilk Solids (2%), Salt.",
    lines: [
      { text: "INGREDIENTS: Refined Wheat Flour, Sugar,", confidence: 95, height: 21 },
      { text: "Milk Solids (2%), Salt.", confidence: 94, height: 21 },
    ],
    leftOut: {
      text: "NUTRITIONAL INFORMATION\nEnergy 480 kcal\nSaturated Fat 9.2 g",
      lines: [
        { text: "NUTRITIONAL INFORMATION", confidence: 96, height: 16 },
        { text: "Energy 480 kcal", confidence: 92, height: 21 },
        { text: "Saturated Fat 9.2 g", confidence: 40, height: 21 },
      ],
    },
  };

  it("shows what was left out, and can add it back (with its confidence)", async () => {
    const user = await toReview(WITH_TABLE);
    expect(textBox().value).toBe("INGREDIENTS: Refined Wheat Flour, Sugar,\nMilk Solids (2%), Salt.");
    expect(screen.getByText(/We left out what looks like a nutrition table/)).toBeTruthy();
    expect(screen.getByText(/Energy 480 kcal/)).toBeTruthy();
    // The table's weak line doesn't count while it's left out.
    expect(screen.queryByText(/weren't read clearly/)).toBeNull();

    await user.click(button("Add it back to the text"));
    expect(textBox().value).toBe(
      "INGREDIENTS: Refined Wheat Flour, Sugar,\nMilk Solids (2%), Salt.\n\nNUTRITIONAL INFORMATION\nEnergy 480 kcal\nSaturated Fat 9.2 g",
    );
    expect(screen.queryByRole("button", { name: "Add it back to the text" })).toBeNull();
    expect(screen.getByText(/weren't read clearly/)).toBeTruthy();

    checkLabel.mockResolvedValue(undefined);
    await user.click(button("Check ingredients"));
    expect(checkLabel.mock.calls[0][0]).toMatchObject({ ocrConfidence: 40 });
    expect(checkLabel.mock.calls[0][0].ocrText).toContain("NUTRITIONAL INFORMATION");
  });

  it("no left-out note when nothing was left out", async () => {
    await toReview(CLEAR);
    expect(screen.queryByText(/We left out/)).toBeNull();
  });
});
