import type { AccountCenterTokenSet } from "./types";

function decodeBase64UrlToUtf8(segment: string): string | null {
  try {
    const normalized = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLength = (4 - (normalized.length % 4)) % 4;
    const padded = normalized + "=".repeat(padLength);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * Decode a JWT payload segment without verifying its cryptographic signature.
 * Intended for client-side claim inspection (e.g. `owner` / `sub` consistency).
 * Signature verification remains the responsibility of the Gateway/resource server.
 */
export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3 || !parts[1]) return null;
  const json = decodeBase64UrlToUtf8(parts[1]);
  if (!json) return null;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Extract claims from a token set, preferring `idToken` over `accessToken`.
 */
export function extractTokenClaims(
  tokens: Pick<AccountCenterTokenSet, "idToken" | "accessToken">,
): Record<string, unknown> | null {
  if (tokens.idToken) {
    const idClaims = decodeJwtPayload(tokens.idToken);
    if (idClaims) return idClaims;
  }
  return decodeJwtPayload(tokens.accessToken);
}
