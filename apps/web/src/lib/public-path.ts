const SHARE_HOST = "school.teatimeteachers.com";

function isAbsoluteUrl(path: string) {
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(path) || path.startsWith("//");
}

function normalize(path: string) {
  if (!path) return "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function currentPublicPrefix() {
  if (typeof window !== "undefined") {
    if (window.location.hostname === SHARE_HOST) {
      const name = window.location.pathname.split("/").filter(Boolean)[0] ?? "";
      return name ? `/${name}` : "";
    }
    return "";
  }
  return process.env.TEATIME_PUBLIC_PREFIX ?? "";
}

export function publicPath(path: string) {
  if (!path || isAbsoluteUrl(path)) return path;
  const next = normalize(path);
  const prefix = currentPublicPrefix();
  if (!prefix) return next;
  if (next === prefix || next.startsWith(`${prefix}/`) || next.startsWith(`${prefix}?`)) return next;
  return `${prefix}${next}`;
}
