import type { PDFPageProxy } from "pdfjs-dist";

export class PdfReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfReadError";
  }
}

export type PdfPageReading = {
  number: number;
  text: string;
  image: string | null;
};

/** A page with this little stored text is a picture, usually a scan. */
const TEXT_PAGE_LETTERS = 40;
const PAGE_EDGE = 1600;

export function pageIsPicture(text: string) {
  return (text.match(/[A-Za-z0-9]/g) ?? []).length < TEXT_PAGE_LETTERS;
}

function bytesFromDataUrl(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || dataUrl.length > 8_000_000) return null;
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

function pageText(items: { str?: string; hasEOL?: boolean }[]) {
  let text = "";
  for (const item of items) {
    if (!item.str) continue;
    text += item.str;
    text += item.hasEOL ? "\n" : " ";
  }
  return text.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

async function renderPage(page: PDFPageProxy) {
  const base = page.getViewport({ scale: 1 });
  const longest = Math.max(base.width, base.height) || 1;
  const viewport = page.getViewport({ scale: Math.min(150 / 72, PAGE_EDGE / longest) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const context = canvas.getContext("2d");
  if (!context) throw new PdfReadError("That PDF could not be read.");
  await page.render({ canvasContext: context, viewport }).promise;
  const image = canvas.toDataURL("image/jpeg", 0.72);
  page.cleanup();
  if (!image.startsWith("data:image/jpeg") || image.length > 8_000_000) throw new PdfReadError("That PDF could not be read.");
  return image;
}

export async function readPdfPages(dataUrl: string): Promise<PdfPageReading[]> {
  const bytes = bytesFromDataUrl(dataUrl);
  if (!bytes) throw new PdfReadError("That PDF could not be read.");
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const task = pdfjs.getDocument({
    data: bytes,
    isEvalSupported: false,
    standardFontDataUrl: "/standard_fonts/",
  });
  try {
    const pdf = await task.promise;
    const pages: PdfPageReading[] = [];
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number);
      const content = await page.getTextContent();
      const text = pageText(content.items as { str?: string; hasEOL?: boolean }[]);
      const image = pageIsPicture(text) ? await renderPage(page) : null;
      if (!image) page.cleanup();
      pages.push({ number, text, image });
    }
    await pdf.destroy();
    if (pages.length === 0) throw new PdfReadError("That PDF could not be read.");
    return pages;
  } catch (error) {
    await task.destroy().catch(() => undefined);
    if (error instanceof PdfReadError) throw error;
    const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
    if (name === "PasswordException") throw new PdfReadError("That PDF is protected, so it could not be read.");
    throw new PdfReadError("That PDF could not be read.");
  }
}

export function documentReading(filename: string, pages: { number: number; text: string }[]) {
  return [`Document: ${filename}`, ...pages.map((page) => `Page ${page.number}\n${page.text.trim() || "This page is blank."}`)].join("\n\n");
}
