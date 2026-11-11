// Runs Tesseract.js on a label photo, in the browser only (Phase 5).
// The photo never leaves the device: it is decoded here, cropped, cleaned up
// on a canvas and read by a Web Worker. Tesseract.js is imported only when
// this runs (like @zxing/browser in Phase 4), and its files come from our own
// site (public/tesseract/, copied by scripts/copy-tesseract.mjs), not a CDN.
import { cropToPixels, enlargeScale, scaleFor, TextTooSmallError, tooSmallToRead, WHOLE_PHOTO, type CropRect } from "./crop";
import { collectBlocks, textLineHeight, type BlockText, type OcrLineDetail } from "./blocks";
import { readJpegInfo, swapsSides } from "./jpeg-info";
import { grayToRgba, preprocess, type PreprocessSteps } from "./preprocess";

export type OcrProgress =
  /** Downloading / starting the text reader (first time: about 4 MB). */
  | { stage: "loading" }
  /** Reading the photo, 0–1. `pass` 2 is the enlarged second read. */
  | { stage: "reading"; progress: number; pass: 1 | 2 };

export type { OcrLineDetail } from "./blocks";

export type OcrOutput = {
  text: string;
  lines: OcrLineDetail[];
  /** Blocks that look like a nutrition table, left out of `text`; null if none. */
  leftOut: BlockText | null;
};

type CropPixels = { left: number; top: number; width: number; height: number };

export type ReadOptions = {
  /** Part of the upright photo to read (fractions). Default: the whole photo. */
  crop?: CropRect;
  /**
   * Add the adaptive threshold ("Boost faded or shiny text"). Measured
   * 2026-10-28: it helps faded and glare photos but loses accuracy on small
   * print and lowers confidence, so it is opt-in. Sharpen is always on.
   */
  boost?: boolean;
};

// Bump when public/tesseract/lang/eng.traineddata.gz changes, so phones that
// cached the old language data (in IndexedDB) fetch the new one.
const LANG_CACHE_PATH = "allergyguard-ocr-eng-best-int-1";

/**
 * Longest wait for the text reader to start (first time: about 7 MB to
 * download on a phone). Tesseract.js never settles createWorker() if its
 * WebAssembly fails to start inside the worker (e.g. blocked by the CSP), so
 * without a limit the screen would say "Reading…" forever.
 */
export const WORKER_START_TIMEOUT_MS = 120_000;

/** `work`, or a rejection after `ms` or as soon as `signal` aborts, whichever comes first. */
async function withTimeLimit<T>(work: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const giveUp = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("The text reader didn't start in time")), ms);
    onAbort = () => reject(signal?.reason);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
  try {
    return await Promise.race([work, giveUp]);
  } finally {
    clearTimeout(timer);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  }
}

async function decode(photo: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(photo, { imageOrientation: "from-image" });
  } catch {
    const url = URL.createObjectURL(photo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Canvas transform that displays a stored image upright for EXIF orientation 2–8. */
function applyOrientation(ctx: CanvasRenderingContext2D, orientation: number, w: number, h: number) {
  // w, h: size of the upright (output) canvas.
  switch (orientation) {
    case 2: ctx.transform(-1, 0, 0, 1, w, 0); break;
    case 3: ctx.transform(-1, 0, 0, -1, w, h); break;
    case 4: ctx.transform(1, 0, 0, -1, 0, h); break;
    case 5: ctx.transform(0, 1, 1, 0, 0, 0); break;
    case 6: ctx.transform(0, 1, -1, 0, w, 0); break;
    case 7: ctx.transform(0, -1, -1, 0, w, h); break;
    case 8: ctx.transform(0, -1, 1, 0, 0, h); break;
  }
}

type Upright = {
  source: CanvasImageSource;
  width: number;
  height: number;
  release: () => void;
};

/** Decodes the photo the right way up. */
async function decodeUpright(photo: Blob): Promise<Upright> {
  const jpeg =
    photo.type === "image/jpeg" || photo.type === "" ? readJpegInfo(await photo.slice(0, 256 * 1024).arrayBuffer()) : null;
  const image = await decode(photo);
  const dw = "naturalWidth" in image ? image.naturalWidth : image.width;
  const dh = "naturalHeight" in image ? image.naturalHeight : image.height;
  if (!dw || !dh) throw new Error("empty image");
  const release = () => {
    if ("close" in image) image.close();
  };

  // The browser should have applied EXIF orientation. If the decoded size
  // still equals the stored size for an orientation that swaps sides, it
  // didn't: rotate it ourselves so Tesseract never reads text sideways.
  const needsRotation = jpeg !== null && jpeg.orientation !== 1;
  const ignored = needsRotation && swapsSides(jpeg.orientation) && dw === jpeg.width && dh === jpeg.height;
  if (!ignored) return { source: image, width: dw, height: dh, release };
  const canvas = document.createElement("canvas");
  canvas.width = dh;
  canvas.height = dw;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no canvas");
  applyOrientation(ctx, jpeg.orientation, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  release();
  return { source: canvas, width: dh, height: dw, release: () => {} };
}

/** The crop, scaled and cleaned up, ready for Tesseract. */
function renderCrop(up: Upright, crop: CropPixels, scale: number, steps: PreprocessSteps): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(crop.width * scale));
  canvas.height = Math.max(1, Math.round(crop.height * scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(up.source, crop.left, crop.top, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const grey = preprocess(pixels.data, canvas.width, canvas.height, steps);
  pixels.data.set(grayToRgba(grey));
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}

/**
 * Reads the text on a label photo. The worker is always shut down afterwards
 * (memory on phones), and straight away if `signal` aborts. Rejects with
 * TextTooSmallError when the text is too small to read, even enlarged.
 */
export async function readLabelPhoto(
  photo: Blob,
  onProgress: (p: OcrProgress) => void,
  signal?: AbortSignal,
  options: ReadOptions = {},
): Promise<OcrOutput> {
  onProgress({ stage: "loading" });
  const [up, { createWorker, OEM, PSM }] = await Promise.all([decodeUpright(photo), import("tesseract.js")]);
  try {
    signal?.throwIfAborted();
    const crop = cropToPixels(options.crop ?? WHOLE_PHOTO, up.width, up.height);
    const steps: PreprocessSteps = { contrast: false, sharpen: true, threshold: options.boost === true };

    const origin = window.location.origin;
    let pass: 1 | 2 = 1;
    const worker = await withTimeLimit(
      createWorker("eng", OEM.LSTM_ONLY, {
        workerPath: `${origin}/tesseract/worker.min.js`,
        workerBlobURL: false,
        corePath: `${origin}/tesseract/core`,
        langPath: `${origin}/tesseract/lang`,
        cachePath: LANG_CACHE_PATH,
        logger: (m) => {
          if (m.status === "recognizing text") onProgress({ stage: "reading", progress: m.progress, pass });
        },
        // Errors reach the caller through the rejected promise; don't also throw them uncaught.
        errorHandler: (e) => console.error("Tesseract worker error", e),
      }),
      WORKER_START_TIMEOUT_MS,
      signal,
    );
    const stop = () => void worker.terminate();
    signal?.addEventListener("abort", stop, { once: true });
    try {
      // Automatic layout (2026-11-11). The library default is one single block,
      // which reads side-by-side columns straight across ("58.3%, Sugar, Edible
      // Vegetable | NUTRITIONAL INFORMATION").
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO });
      const read = async (scale: number) => {
        const canvas = renderCrop(up, crop, scale, steps);
        signal?.throwIfAborted();
        const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true });
        signal?.throwIfAborted();
        const blocks = data.blocks ?? [];
        const collected = collectBlocks(blocks);
        // Text size from every line, left-out blocks included: it's a property of the photo.
        const allLines = [...collected.lines, ...(collected.leftOut?.lines ?? [])];
        return { scale, ...collected, page: data.confidence, medianLineHeight: textLineHeight(allLines), found: allLines.length };
      };

      // Crop first, then scale: full size unless the crop is over the limits.
      const first = await read(scaleFor(crop.width, crop.height));
      let kept = first;
      const bigger = enlargeScale(first.scale, first.medianLineHeight, crop.width, crop.height);
      // Still too small even at the biggest size we can read: Tesseract would
      // only return junk. Skip the second read and ask the user to move closer.
      if (tooSmallToRead(first.medianLineHeight, first.scale, bigger ?? first.scale)) throw new TextTooSmallError();
      if (bigger !== null) {
        // The text came out too small (or wasn't found): read it again enlarged, keep the better read.
        pass = 2;
        const second = await read(bigger);
        const nothingFound = first.found === 0 && second.found === 0;
        if (nothingFound || tooSmallToRead(second.medianLineHeight, second.scale, second.scale)) {
          throw new TextTooSmallError();
        }
        if (second.page >= first.page) kept = second;
      }
      return { text: kept.text, lines: kept.lines, leftOut: kept.leftOut };
    } finally {
      signal?.removeEventListener("abort", stop);
      await worker.terminate().catch(() => {});
    }
  } finally {
    up.release();
  }
}
