export type TeacherAttachment = {
  filename: string;
  mimeType: string;
  dataUrl: string;
  partKind: "image" | "text";
};

const KINDS: Record<string, { mimeType: string; partKind: "image" | "text" }> = {
  docx: { mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", partKind: "text" },
  xlsx: { mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", partKind: "text" },
  pptx: { mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation", partKind: "text" },
  pdf: { mimeType: "application/pdf", partKind: "text" },
  txt: { mimeType: "text/plain", partKind: "text" },
  csv: { mimeType: "text/csv", partKind: "text" },
  md: { mimeType: "text/markdown", partKind: "text" },
  png: { mimeType: "image/png", partKind: "image" },
  jpg: { mimeType: "image/jpeg", partKind: "image" },
  jpeg: { mimeType: "image/jpeg", partKind: "image" },
};

export const ATTACH_LIMIT = 5;
const DATA_URL_LIMIT = 8_000_000;
const BYTE_LIMIT = 5_500_000;

export function sanitizeTeacherName(name: string) {
  const base = name.split(/[/\\]/).pop() ?? "";
  const clean = base.replace(/[^A-Za-z0-9._-]/g, "_").replace(/_+/g, "_").slice(0, 80);
  return clean.length > 0 && clean !== "." && clean !== ".." ? clean : "";
}

function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function uniqueTeacherName(wanted: string, used: string[]) {
  const taken = new Set(used.map((name) => name.toLowerCase()));
  const dot = wanted.lastIndexOf(".");
  const ext = dot > 0 ? wanted.slice(dot) : "";
  const stem = dot > 0 ? wanted.slice(0, dot) : wanted;
  const fit = (extra: number) => {
    const suffix = extra > 0 ? `-${extra}` : "";
    const room = 80 - suffix.length - ext.length;
    return `${stem.slice(0, Math.max(1, room))}${suffix}${ext}`;
  };
  if (!taken.has(fit(0).toLowerCase())) return fit(0);
  let extra = 2;
  let name = fit(extra);
  while (taken.has(name.toLowerCase())) {
    extra += 1;
    name = fit(extra);
  }
  return name;
}

function decodedBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return null;
  try {
    const binary = atob(dataUrl.slice(comma + 1));
    return binary.length;
  } catch {
    return null;
  }
}

export function acceptTeacherFile(input: { name: string; dataUrl: string; existingNames: string[] }) {
  if (input.existingNames.length >= ATTACH_LIMIT) return { ok: false as const, error: "You can attach up to five files." };
  const extension = extensionOf(input.name);
  const kind = KINDS[extension];
  if (!kind) return { ok: false as const, error: "That kind of file cannot be attached." };
  const safe = sanitizeTeacherName(input.name);
  if (!safe || extensionOf(safe) !== extension) return { ok: false as const, error: "That kind of file cannot be attached." };
  const bytes = decodedBytes(input.dataUrl);
  if (bytes === null || bytes < 1) return { ok: false as const, error: "That file is empty." };
  if (input.dataUrl.length > DATA_URL_LIMIT || bytes > BYTE_LIMIT) return { ok: false as const, error: "That file is too large to keep." };
  return {
    ok: true as const,
    file: {
      filename: uniqueTeacherName(safe, input.existingNames),
      mimeType: kind.mimeType,
      dataUrl: input.dataUrl,
      partKind: kind.partKind,
    } satisfies TeacherAttachment,
  };
}

export function rejectStoredTeacherFile(filename: string, dataUrl: string) {
  const extension = extensionOf(filename);
  if (!KINDS[extension] || extensionOf(sanitizeTeacherName(filename)) !== extension) return "That kind of file cannot be attached.";
  const bytes = decodedBytes(dataUrl);
  if (bytes === null || bytes < 1) return "That file is empty.";
  if (dataUrl.length > DATA_URL_LIMIT || bytes > BYTE_LIMIT) return "That file is too large to keep.";
  return "";
}
