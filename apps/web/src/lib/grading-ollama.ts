import { seeOpenAiPictures } from "@teatime/client-ai";
import { documentReading, PdfReadError, readPdfPages } from "./read-pdf";

/** Each scanned page is read this many times before the next page starts. */
export const scanPasses = 5;

const firstReading = [
  "Read this scanned page from top to bottom.",
  "Write down everything you can see: printed text, handwriting, numbers, labels, tables, diagrams, drawings, arrows, scribbles, and crossed-out work.",
  "Describe each diagram so the page can be understood without seeing it.",
  "Do not grade the page. Do not skip anything because it is messy or hard to read.",
  "Return only the reading of the page.",
].join(" ");

function nextReading(earlier: string, attempt: number) {
  return [
    "This is the same scanned page again.",
    `Reading ${attempt} is below. It is incomplete.`,
    "Look at the page and find anything that reading missed: printed text, handwriting, numbers, labels, tables, diagrams, drawings, arrows, scribbles, or crossed-out work.",
    "Add what was missing.",
    "Return the full reading of the page, with those additions included.",
    "Keep what the earlier reading already has.",
    "Do not return only the new pieces. Do not leave out a line because it was already written down.",
    "Do not grade the page.",
    "",
    `Reading ${attempt}:`,
    earlier,
  ].join("\n");
}

export function looseJson(text: string) {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start < 0 || end <= start) return trimmed;
  return trimmed.slice(start, end + 1);
}

export async function transcribePdf(options: {
  dataUrl: string;
  filename: string;
  apiKey: string;
  baseUrl?: string;
  model: string;
  onProgress: (page: number, pages: number, pass: number) => void;
  onSeen?: () => void;
}) {
  const pages = await readPdfPages(options.dataUrl);
  const blocks: { number: number; text: string }[] = [];
  let pictures = 0;
  let missed = 0;
  for (const page of pages) {
    if (!page.image) {
      blocks.push({ number: page.number, text: page.text });
      continue;
    }
    pictures += 1;
    let reading = "";
    let attempt = 0;
    for (let pass = 1; pass <= scanPasses; pass += 1) {
      options.onProgress(page.number, pages.length, pass);
      try {
        const next = await seeOpenAiPictures({
          apiKey: options.apiKey,
          baseUrl: options.baseUrl,
          model: options.model,
          promptLimit: 100_000,
          prompt: reading ? nextReading(reading, attempt) : firstReading,
          images: [{ dataUrl: page.image }],
        });
        if (next.trim()) {
          reading = next.trim();
          attempt += 1;
          options.onSeen?.();
        }
      } catch {
        // A later pass can still fill in what this one missed.
      }
    }
    if (!reading) {
      missed += 1;
      blocks.push({ number: page.number, text: "This page could not be read." });
    } else blocks.push({ number: page.number, text: reading });
  }
  const hasText = pages.some((page) => !page.image && page.text.trim());
  if (pictures > 0 && missed === pictures && !hasText) throw new PdfReadError("That PDF could not be read.");
  return documentReading(options.filename, blocks).slice(0, 500_000);
}
