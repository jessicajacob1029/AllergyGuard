// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// A text reader that never becomes ready: what Tesseract.js does when its
// WebAssembly can't start inside the worker (seen with the page CSP, 2026-11-03).
const createWorker = vi.hoisted(() => vi.fn(() => new Promise(() => {})));
vi.mock("tesseract.js", () => ({ createWorker, OEM: { LSTM_ONLY: 1 }, PSM: { AUTO: "3" } }));

import { TextTooSmallError } from "./crop";
import { readLabelPhoto, WORKER_START_TIMEOUT_MS } from "./run-ocr";

const png = () => new Blob(["not really a png"], { type: "image/png" });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 800, height: 600, close: () => {} })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  createWorker.mockClear();
});

describe("readLabelPhoto: the text reader doesn't start", () => {
  it("gives up after the time limit instead of saying 'Reading…' forever", async () => {
    const result = readLabelPhoto(png(), () => {});
    const settled = expect(result).rejects.toThrow("didn't start in time");
    await vi.advanceTimersByTimeAsync(WORKER_START_TIMEOUT_MS);
    await settled;
    expect(createWorker).toHaveBeenCalledOnce();
  });

  it("stops waiting as soon as the user cancels", async () => {
    const controller = new AbortController();
    const result = readLabelPhoto(png(), () => {}, controller.signal);
    const settled = expect(result).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(10);
    controller.abort();
    await settled;
  });

  it("loads the reader only from this site's /tesseract/ files", async () => {
    void readLabelPhoto(png(), () => {}).catch(() => {});
    await vi.advanceTimersByTimeAsync(10);
    const options = (createWorker.mock.calls[0] as unknown[])[2] as Record<string, unknown>;
    const origin = window.location.origin;
    expect(options.workerPath).toBe(`${origin}/tesseract/worker.min.js`);
    expect(options.workerBlobURL).toBe(false);
    expect(options.corePath).toBe(`${origin}/tesseract/core`);
    expect(options.langPath).toBe(`${origin}/tesseract/lang`);
  });
});

/** A Tesseract result with one line per height (px), all reading `text`. */
function result(heights: number[], text = "INGREDIENTS: Wheat flour, sugar, milk solids", page = 85) {
  const lines = heights.map((h) => ({ text, confidence: page, bbox: { y0: 0, y1: h } }));
  const blockText = lines.map((l) => l.text).join("\n");
  return { data: { text: blockText, confidence: heights.length ? page : 0, blocks: [{ text: blockText, paragraphs: [{ lines }] }] } };
}

describe("readLabelPhoto: text too small to read (2026-11-11)", () => {
  let recognize: ReturnType<typeof vi.fn>;
  let setParameters: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.useRealTimers();
    // A 400×300 photo: read at full size first, then doubled if the lines are small.
    vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 400, height: 300, close: () => {} })));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      () =>
        ({
          drawImage: () => {},
          getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData: () => {},
        }) as unknown as CanvasRenderingContext2D,
    );
    recognize = vi.fn();
    setParameters = vi.fn(async () => ({}));
    createWorker.mockImplementationOnce(
      () => Promise.resolve({ recognize, setParameters, terminate: vi.fn(async () => {}) }) as never,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it("3–4 px text (6 px lines, 12 px even doubled): stops after one read with TextTooSmallError", async () => {
    recognize.mockResolvedValueOnce(result([6, 5, 6], "NGAEDENTS Rafred wheat flow asda"));
    await expect(readLabelPhoto(png(), () => {})).rejects.toBeInstanceOf(TextTooSmallError);
    expect(recognize).toHaveBeenCalledOnce();
  });

  it("nothing found at full size, junk 11 px lines doubled: TextTooSmallError", async () => {
    recognize.mockResolvedValueOnce(result([])).mockResolvedValueOnce(result([11, 11, 12], "Bang Ages, dined Lat"));
    await expect(readLabelPhoto(png(), () => {})).rejects.toBeInstanceOf(TextTooSmallError);
    expect(recognize).toHaveBeenCalledTimes(2);
  });

  it("nothing found at either size: TextTooSmallError", async () => {
    recognize.mockResolvedValue(result([]));
    await expect(readLabelPhoto(png(), () => {})).rejects.toBeInstanceOf(TextTooSmallError);
    expect(recognize).toHaveBeenCalledTimes(2);
  });

  it("small but readable (9 px lines, 17 px doubled): the enlarged text is returned", async () => {
    recognize.mockResolvedValueOnce(result([9, 9, 9], "INGREDIENTS: Rfned wheat", 50)).mockResolvedValueOnce(result([17, 16, 16]));
    const out = await readLabelPhoto(png(), () => {});
    expect(out.text).toContain("INGREDIENTS: Wheat flour, sugar, milk solids");
    expect(out.lines.map((l) => l.height)).toEqual([17, 16, 16]);
  });

  it("reads with automatic layout (PSM 3), so side-by-side columns are separate blocks", async () => {
    recognize.mockResolvedValueOnce(result([32, 30]));
    await readLabelPhoto(png(), () => {});
    expect(setParameters).toHaveBeenCalledWith({ tessedit_pageseg_mode: "3" });
    expect(setParameters.mock.invocationCallOrder[0]).toBeLessThan(recognize.mock.invocationCallOrder[0]);
  });

  it("a nutrition table block is left out of the text and returned separately", async () => {
    const line = (text: string) => ({ text, confidence: 90, bbox: { y0: 0, y1: 24 } });
    recognize.mockResolvedValueOnce({
      data: {
        text: "",
        confidence: 90,
        blocks: [
          { text: "INGREDIENTS: Wheat flour, sugar, milk solids\n", paragraphs: [{ lines: [line("INGREDIENTS: Wheat flour, sugar, milk solids")] }] },
          { text: "NUTRITIONAL INFORMATION\n", paragraphs: [{ lines: [line("NUTRITIONAL INFORMATION")] }] },
        ],
      },
    });
    const out = await readLabelPhoto(png(), () => {});
    expect(out.text).toBe("INGREDIENTS: Wheat flour, sugar, milk solids");
    expect(out.lines).toHaveLength(1);
    expect(out.leftOut?.text).toBe("NUTRITIONAL INFORMATION");
  });

  it("a short junk line can't make tiny text look big enough (letter-weighted size)", async () => {
    recognize.mockResolvedValueOnce({
      data: {
        text: "",
        confidence: 36,
        blocks: [
          {
            text: "x",
            paragraphs: [
              {
                lines: [
                  { text: "CAEDENTE Reed asi fea uni, eg ace vous Baie i wi 45), Fe a1 es", confidence: 37, bbox: { y0: 0, y1: 6 } },
                  { text: "Epis igre ment rr rr ==", confidence: 32, bbox: { y0: 0, y1: 17 } },
                ],
              },
            ],
          },
        ],
      },
    });
    await expect(readLabelPhoto(png(), () => {})).rejects.toBeInstanceOf(TextTooSmallError);
  });

  it("text tall enough: one read, unchanged", async () => {
    recognize.mockResolvedValueOnce(result([32, 30]));
    const out = await readLabelPhoto(png(), () => {});
    expect(out.lines).toHaveLength(2);
    expect(recognize).toHaveBeenCalledOnce();
  });
});
