export class OfficeReadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OfficeReadError";
  }
}

const OFFICE = new Set(["docx", "xlsx", "pptx", "txt", "csv", "md", "markdown"]);

export function officeExtension(filename: string) {
  const dot = filename.lastIndexOf(".");
  return dot > 0 ? filename.slice(dot + 1).toLowerCase() : "";
}

export function isOfficeFile(file: { filename?: string | null; mimeType?: string | null }) {
  if (OFFICE.has(officeExtension(file.filename ?? ""))) return true;
  const mime = (file.mimeType ?? "").toLowerCase();
  return (
    mime.includes("wordprocessingml") ||
    mime.includes("spreadsheetml") ||
    mime.includes("presentationml") ||
    mime === "text/csv" ||
    mime === "text/markdown"
  );
}

function decodeXml(value: string) {
  return value
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, digits: string) => String.fromCodePoint(Number(digits)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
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

async function inflate(payload: Uint8Array) {
  const stream = new Blob([payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength) as ArrayBuffer]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  const earliest = Math.max(0, bytes.length - 22 - 65535);
  for (let index = bytes.length - 22; index >= earliest; index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd < 0) throw new OfficeReadError("That document could not be read.");
  const count = view.getUint16(eocd + 10, true);
  let cursor = view.getUint32(eocd + 16, true);
  const files = new Map<string, Uint8Array>();
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > bytes.length || view.getUint32(cursor, true) !== 0x02014b50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressed = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = new TextDecoder().decode(bytes.slice(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!name || name.endsWith("/")) continue;
    if (localOffset + 30 > bytes.length) continue;
    const localName = view.getUint16(localOffset + 26, true);
    const localExtra = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localName + localExtra;
    const dataEnd = dataStart + compressed;
    if (dataEnd > bytes.length) continue;
    const payload = bytes.slice(dataStart, dataEnd);
    if (method === 0) files.set(name, payload);
    else if (method === 8) files.set(name, await inflate(payload));
  }
  return files;
}

function xmlText(files: Map<string, Uint8Array>, name: string) {
  const bytes = files.get(name);
  return bytes ? new TextDecoder().decode(bytes) : "";
}

function slideBody(xml: string) {
  const lines: string[] = [];
  for (const paragraph of xml.split(/<\/a:p>/)) {
    const bits = [...paragraph.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((match) => decodeXml(match[1]));
    const line = bits.join("").trim();
    if (line) lines.push(line);
  }
  return lines.join("\n").trim();
}

function sharedStrings(xml: string) {
  if (!xml) return [];
  return xml.split(/<\/si>/).slice(0, -1).map((item) =>
    [...item.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => decodeXml(match[1])).join(""),
  );
}

function sheetBody(xml: string, strings: string[]) {
  const lines: string[] = [];
  for (const row of xml.split(/<\/row>/)) {
    const cells = [...row.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)];
    if (cells.length === 0) continue;
    const values = cells.map((cell) => {
      const type = /\bt="([^"]+)"/.exec(cell[1])?.[1] ?? "";
      if (type === "inlineStr") {
        return [...cell[2].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((match) => decodeXml(match[1])).join("");
      }
      const raw = decodeXml(/<v>([^<]*)<\/v>/.exec(cell[2])?.[1] ?? "");
      if (type === "s") return strings[Number(raw)] ?? "";
      if (type === "b") return raw === "1" ? "TRUE" : "FALSE";
      return raw;
    });
    if (values.some((value) => value.trim())) lines.push(values.join("\t"));
  }
  return lines.join("\n").trim();
}

function zipJoin(base: string, target: string) {
  const start = target.startsWith("/") ? target.slice(1) : `${base.slice(0, base.lastIndexOf("/") + 1)}${target}`;
  const stack: string[] = [];
  for (const part of start.split("/")) {
    if (part === "..") stack.pop();
    else if (part && part !== ".") stack.push(part);
  }
  return stack.join("/");
}

function namedTargets(files: Map<string, Uint8Array>, listXml: string, relsName: string, relsBase: string) {
  const rels = xmlText(files, relsName);
  const ids = new Map<string, string>();
  for (const tag of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    const target = /\bTarget="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    if (id && target) ids.set(id, zipJoin(relsBase, target));
  }
  const names: { heading: string; path: string }[] = [];
  for (const tag of listXml.matchAll(/<[^>]*\br:id="[^"]+"[^>]*\/?>/g)) {
    const id = /\br:id="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    const path = ids.get(id);
    if (!path) continue;
    names.push({ heading: decodeXml(/\bname="([^"]+)"/.exec(tag[0])?.[1] ?? ""), path });
  }
  if (names.length > 0) return names;
  return [...ids.values()].map((path) => ({ heading: "", path }));
}

function numbered(files: Map<string, Uint8Array>, pattern: RegExp) {
  return [...files.keys()]
    .filter((name) => pattern.test(name))
    .sort((left, right) => {
      const a = Number(/\d+/.exec(left)?.[0] ?? 0);
      const b = Number(/\d+/.exec(right)?.[0] ?? 0);
      return a - b;
    });
}

async function readDocx(files: Map<string, Uint8Array>) {
  const parts = ["word/document.xml", ...numbered(files, /^word\/header\d+\.xml$/), ...numbered(files, /^word\/footer\d+\.xml$/), "word/footnotes.xml", "word/endnotes.xml"];
  const pieces: OfficePiece[] = [];
  for (const name of parts) {
    const xml = xmlText(files, name);
    if (!xml) continue;
    pieces.push(...takePieces(xml, await imageMap(files, name), "word"));
  }
  return pieces;
}

async function readPptx(files: Map<string, Uint8Array>) {
  const listed = namedTargets(files, xmlText(files, "ppt/presentation.xml"), "ppt/_rels/presentation.xml.rels", "ppt/presentation.xml");
  const slides = listed.filter((item) => /\/slides\/slide\d+\.xml$/.test(item.path));
  const paths = slides.length > 0 ? slides.map((item) => item.path) : numbered(files, /^ppt\/slides\/slide\d+\.xml$/);
  const pieces: OfficePiece[] = [];
  for (const [index, path] of paths.entries()) {
    const body = takePieces(xmlText(files, path), await imageMap(files, path), "slide");
    const notes = slideBody(xmlText(files, path.replace("/slides/slide", "/notesSlides/notesSlide")));
    const useful = body.some((piece) => piece.kind === "image" || piece.text !== "This picture could not be read.");
    if (!useful && !notes) continue;
    const blank: OfficePiece = { kind: "text", text: "This slide has no text." };
    pieces.push({ kind: "text", text: `Slide ${index + 1}` });
    pieces.push(...(body.length > 0 ? body : [blank]));
    if (notes && notes !== body.filter((piece) => piece.kind === "text").map((piece) => piece.text).join("\n")) {
      pieces.push({ kind: "text", text: `Speaker notes:\n${notes}` });
    }
  }
  return pieces;
}

async function readXlsx(files: Map<string, Uint8Array>) {
  const strings = sharedStrings(xmlText(files, "xl/sharedStrings.xml"));
  const listed = namedTargets(files, xmlText(files, "xl/workbook.xml"), "xl/_rels/workbook.xml.rels", "xl/workbook.xml");
  const sheets = listed.filter((item) => /worksheets\/sheet\d+\.xml$/.test(item.path));
  const chosen = sheets.length > 0 ? sheets : numbered(files, /^xl\/worksheets\/sheet\d+\.xml$/).map((path, index) => ({ heading: `Sheet ${index + 1}`, path }));
  const pieces: OfficePiece[] = [];
  let any = false;
  for (const [index, sheet] of chosen.entries()) {
    const body = sheetBody(xmlText(files, sheet.path), strings);
    const pictures = await drawingPieces(files, sheet.path);
    const heading = sheet.heading || `Sheet ${index + 1}`;
    if (!body && pictures.length === 0) {
      pieces.push({ kind: "text", text: `${heading}\nThis sheet is empty.` });
      continue;
    }
    any = true;
    pieces.push({ kind: "text", text: body ? `${heading}\n${body}` : heading });
    pieces.push(...pictures);
  }
  return any ? pieces : [];
}

export type OfficePiece = { kind: "text"; text: string } | { kind: "image"; dataUrl: string };

function relsPath(partPath: string) {
  const slash = partPath.lastIndexOf("/");
  return `${partPath.slice(0, slash + 1)}_rels/${partPath.slice(slash + 1)}.rels`;
}

function toBase64(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return btoa(binary);
}

async function imageUrl(name: string, bytes: Uint8Array | undefined) {
  if (!bytes || bytes.length < 8) return null;
  const lower = name.toLowerCase();
  const mime = lower.endsWith(".png") || (bytes[0] === 0x89 && bytes[1] === 0x50)
    ? "image/png"
    : lower.endsWith(".jpg") || lower.endsWith(".jpeg") || (bytes[0] === 0xff && bytes[1] === 0xd8)
      ? "image/jpeg"
      : lower.endsWith(".gif") || (bytes[0] === 0x47 && bytes[1] === 0x49)
        ? "image/gif"
        : lower.endsWith(".webp")
          ? "image/webp"
          : "";
  if (!mime) return null;
  if (mime === "image/png" || mime === "image/jpeg") {
    const dataUrl = `data:${mime};base64,${toBase64(bytes)}`;
    return dataUrl.length <= 8_000_000 ? dataUrl : null;
  }
  if (typeof document === "undefined") return null;
  try {
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], { type: mime });
    const bitmap = await createImageBitmap(blob);
    const canvas = document.createElement("canvas");
    const longest = Math.max(bitmap.width, bitmap.height) || 1;
    const scale = Math.min(1, 1600 / longest);
    canvas.width = Math.max(1, Math.floor(bitmap.width * scale));
    canvas.height = Math.max(1, Math.floor(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
    return dataUrl.startsWith("data:image/jpeg") && dataUrl.length <= 8_000_000 ? dataUrl : null;
  } catch {
    return null;
  }
}

async function imageMap(files: Map<string, Uint8Array>, partPath: string) {
  const map = new Map<string, string>();
  for (const tag of xmlText(files, relsPath(partPath)).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    const target = decodeXml(/\bTarget="([^"]+)"/.exec(tag[0])?.[1] ?? "");
    const type = /\bType="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    if (!id || !target) continue;
    let decoded = target;
    try {
      decoded = decodeURIComponent(target);
    } catch {
      decoded = target;
    }
    if (!type.includes("/image") && !/\.(png|jpe?g|gif|webp|emf|wmf)$/i.test(decoded)) continue;
    map.set(id, (await imageUrl(decoded, files.get(zipJoin(partPath, decoded)))) ?? "");
  }
  return map;
}

function takePieces(xml: string, images: Map<string, string>, mode: "word" | "slide") {
  const pieces: OfficePiece[] = [];
  let line = "";
  let lastImage = "";
  const flush = () => {
    if (line.trim()) pieces.push({ kind: "text", text: line.trim() });
    line = "";
  };
  const pattern = mode === "word"
    ? /<w:tab\/>|<w:br\/>|<w:cr\/>|<w:t[^>]*>([^<]*)<\/w:t>|<\/w:p>|<a:blip\b[^>]*\br:embed="([^"]+)"|<v:imagedata\b[^>]*\br:id="([^"]+)"/g
    : /<a:t[^>]*>([^<]*)<\/a:t>|<\/a:p>|<a:blip\b[^>]*\br:embed="([^"]+)"/g;
  for (const token of xml.matchAll(pattern)) {
    const raw = token[0];
    if (raw.startsWith("</w:p") || raw.startsWith("</a:p")) flush();
    else if (raw.startsWith("<w:tab")) line += "\t";
    else if (raw.startsWith("<w:br") || raw.startsWith("<w:cr")) line += "\n";
    else if (token[2] || token[3]) {
      const id = token[2] || token[3] || "";
      if (id === lastImage) continue;
      lastImage = id;
      flush();
      const image = images.get(id);
      pieces.push(image ? { kind: "image", dataUrl: image } : { kind: "text", text: "This picture could not be read." });
    } else if (token[1]) {
      lastImage = "";
      line += decodeXml(token[1]);
    }
  }
  flush();
  return pieces;
}

async function drawingPieces(files: Map<string, Uint8Array>, partPath: string) {
  let drawing = "";
  for (const tag of xmlText(files, relsPath(partPath)).matchAll(/<Relationship\b[^>]*>/g)) {
    const type = /\bType="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    const target = /\bTarget="([^"]+)"/.exec(tag[0])?.[1] ?? "";
    if (type.includes("/drawing") && target) drawing = zipJoin(partPath, target);
  }
  if (!drawing) return [];
  return takePieces(xmlText(files, drawing), await imageMap(files, drawing), "slide").filter((piece) => piece.kind === "image" || piece.text === "This picture could not be read.");
}

function plainText(bytes: Uint8Array) {
  const utf16 = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe;
  return new TextDecoder(utf16 ? "utf-16le" : "utf-8").decode(utf16 ? bytes.slice(2) : bytes).replace(/^\uFEFF/, "").trim();
}

function pieceMatters(piece: OfficePiece) {
  if (piece.kind === "image") return true;
  const text = piece.text.trim();
  if (!text || text === "This picture could not be read." || text === "This slide has no text.") return false;
  if (/^Slide \d+$/.test(text)) return false;
  return !text.endsWith("\nThis sheet is empty.");
}

export async function readOfficePieces(dataUrl: string, filename: string) {
  const extension = officeExtension(filename);
  const bytes = bytesFromDataUrl(dataUrl);
  if (!bytes || !OFFICE.has(extension)) throw new OfficeReadError("That document could not be read.");
  let pieces: OfficePiece[] = [];
  if (extension === "txt" || extension === "csv" || extension === "md" || extension === "markdown") {
    const body = plainText(bytes);
    if (body) pieces = [{ kind: "text", text: body }];
  } else {
    try {
      const files = await unzip(bytes);
      if (files.has("EncryptionInfo") || files.has("encryption.xml")) {
        throw new OfficeReadError("That document is protected, so it could not be read.");
      }
      pieces = extension === "docx" ? await readDocx(files) : extension === "pptx" ? await readPptx(files) : await readXlsx(files);
    } catch (error) {
      if (error instanceof OfficeReadError) throw error;
      throw new OfficeReadError("That document could not be read.");
    }
  }
  if (!pieces.some(pieceMatters)) throw new OfficeReadError("That document could not be read.");
  return pieces;
}

export async function readOfficeText(dataUrl: string, filename: string) {
  const pieces = await readOfficePieces(dataUrl, filename);
  const body = pieces.map((piece) => (piece.kind === "text" ? piece.text : "Picture.")).join("\n\n").trim();
  if (!body) throw new OfficeReadError("That document could not be read.");
  return `Document: ${filename}\n\n${body}`.slice(0, 500_000);
}
