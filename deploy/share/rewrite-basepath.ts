import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

export const SHARE_PLACEHOLDER = "/__ttshare__";
const SOURCE = "/opt/teatime/web-share";
const TARGET = "/var/lib/teatime/web-share-run";
const TEXT_EXT = new Set([".js", ".json", ".html", ".rsc", ".txt", ".css", ".map", ".body"]);

async function walk(dir: string, files: string[] = []) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, files);
    else files.push(full);
  }
  return files;
}

function rewriteFlightLengths(text: string, from: string, to: string) {
  if (!text.includes(from)) return text.split(from).join(to);
  return text.replace(/(^|\n)([0-9a-f]+):([^\n]*)/g, (full, lead: string, hex: string, row: string) => {
    if (!row.includes(from) && !full.includes(from)) return full;
    const nextRow = row.split(from).join(to);
    const nextHex = Buffer.byteLength(nextRow, "utf8").toString(16);
    return `${lead}${nextHex}:${nextRow}`;
  }).split(from).join(to);
}

export async function prepareShareCopy(publicName: string) {
  const prefix = `/${publicName}`;
  await rm(TARGET, { recursive: true, force: true });
  await mkdir(TARGET, { recursive: true });
  await cp(SOURCE, TARGET, { recursive: true });
  const files = await walk(TARGET);
  for (const file of files) {
    const ext = path.extname(file).toLowerCase();
    if (ext && !TEXT_EXT.has(ext)) continue;
    let text: string;
    try {
      text = await readFile(file, "utf8");
    } catch {
      continue;
    }
    if (!text.includes(SHARE_PLACEHOLDER) && !text.includes("__ttshare__")) continue;
    const next = rewriteFlightLengths(text, SHARE_PLACEHOLDER, prefix).split("__ttshare__").join(publicName);
    await writeFile(file, next);
  }
  return TARGET;
}

export function shareServerDir(root: string) {
  return path.join(root, "apps/web");
}
