export interface SanitizeRedirectOptions {
  allowLoginPath?: boolean;
}

function hasControlOrBackslash(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) {
      return true;
    }
  }
  return false;
}

/**
 * Validates that `raw` is a safe same-origin relative path (blocks `//evil`, `/\evil`,
 * control characters, cross-origin URLs, and `/login*` redirect loops).
 */
export function sanitizeSameOriginRedirect(
  raw: unknown,
  options?: SanitizeRedirectOptions,
): string | undefined {
  if (typeof raw !== "string") return undefined;
  if (!raw || hasControlOrBackslash(raw)) return undefined;
  if (!raw.startsWith("/") || raw.startsWith("//")) return undefined;

  const origin =
    typeof window !== "undefined" && window.location?.origin
      ? window.location.origin
      : "http://localhost";

  let parsed: URL;
  try {
    parsed = new URL(raw, origin);
  } catch {
    return undefined;
  }

  if (parsed.origin !== origin) return undefined;
  if (
    !options?.allowLoginPath
    && (parsed.pathname === "/login" || parsed.pathname.startsWith("/login/"))
  ) {
    return undefined;
  }

  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function stripSessionSegmentForLogout(path: string): string {
  const parsed = new URL(path, "http://localhost");
  const chatMatch = parsed.pathname.match(/^\/chat\/([^/]+)\/[^/]+$/);
  if (chatMatch) {
    return `/chat/${chatMatch[1]}`;
  }
  if (/^\/academic-poster\/[^/]+$/.test(parsed.pathname)) {
    return "/academic-poster";
  }
  if (/^\/item-studio\/[^/]+$/.test(parsed.pathname)) {
    return "/item-studio";
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function getCurrentRedirectTarget(options?: { stripSession?: boolean }): string | undefined {
  if (typeof window === "undefined") return undefined;
  const pathname = window.location?.pathname;
  if (typeof pathname !== "string" || !pathname || pathname === "/") {
    return undefined;
  }
  const search = typeof window.location?.search === "string" ? window.location.search : "";
  const sanitized = sanitizeSameOriginRedirect(`${pathname}${search}`);
  if (!sanitized) return undefined;
  return options?.stripSession ? stripSessionSegmentForLogout(sanitized) : sanitized;
}
