import { describe, expect, it } from "vitest";
import {
  isRefreshTokenDisabled,
  resolveStorageKey,
  resolveTokenEndpoint,
  validateAccountCenterSpaConfig,
} from "../spa/config";
import type { AccountCenterSpaConfig } from "../spa/types";

function createConfig(allowInsecureHttp?: boolean): AccountCenterSpaConfig {
  return {
    casdoor: {
      authorizationEndpoint: "http://192.168.3.80:8000/login/oauth/authorize",
      allowInsecureHttp,
      tokenEndpoint: "/casdoor-spa/token",
      clientId: "public-client",
      applicationOwner: "built-in",
      applicationName: "genaiw-app",
      redirectUri: "https://app.example.com/login/callback",
    },
    gateway: { baseUrl: "/gateway", resourceUri: "urn:innerfire:platform-gateway" },
  };
}

describe("validateAccountCenterSpaConfig", () => {
  it("rejects a remote HTTP Casdoor public endpoint by default", () => {
    expect(() => validateAccountCenterSpaConfig(createConfig())).toThrow(
      "authorizationEndpoint must use HTTPS outside localhost",
    );
  });

  it("allows a remote HTTP Casdoor public endpoint after explicit opt-in", () => {
    expect(() => validateAccountCenterSpaConfig(createConfig(true))).not.toThrow();
  });

  it("does not allow a non-HTTP protocol through the insecure HTTP opt-in", () => {
    const config = createConfig(true);
    config.casdoor.authorizationEndpoint = "ftp://192.168.3.80/login/oauth/authorize";

    expect(() => validateAccountCenterSpaConfig(config)).toThrow(
      "authorizationEndpoint must use HTTP or HTTPS",
    );
  });

  it("allows an omitted resource URI and validates it when configured", () => {
    const missing = createConfig(true);
    delete missing.gateway.resourceUri;
    expect(() => validateAccountCenterSpaConfig(missing)).not.toThrow();

    const fragmented = createConfig(true);
    fragmented.gateway.resourceUri = "https://gateway.example.com/#fragment";
    expect(() => validateAccountCenterSpaConfig(fragmented)).toThrow("must not contain a fragment");
  });

  it("rejects unsafe application-owned logout path segments", () => {
    for (const value of ["", "..", "built/in", "bad\\name", "bad?name", " bad"]) {
      const config = createConfig(true);
      config.casdoor.applicationOwner = value;
      expect(() => validateAccountCenterSpaConfig(config)).toThrow("applicationOwner must be a safe path segment");
    }
  });

  it("allows a shared application to omit the sign-in organization", () => {
    const config = createConfig(true);
    delete config.casdoor.organization;
    expect(() => validateAccountCenterSpaConfig(config)).not.toThrow();
  });

  it("rejects an unsafe sign-in organization or expectedOrganization and accepts a single path segment", () => {
    const invalid = createConfig(true);
    invalid.casdoor.organization = "org/a";
    expect(() => validateAccountCenterSpaConfig(invalid)).toThrow("organization must be a safe path segment");

    const invalidExpected = createConfig(true);
    invalidExpected.casdoor.expectedOrganization = "org/b";
    expect(() => validateAccountCenterSpaConfig(invalidExpected)).toThrow(
      "expectedOrganization must be a safe path segment",
    );

    const valid = createConfig(true);
    valid.casdoor.organization = "org-a";
    valid.casdoor.expectedOrganization = "org-a";
    expect(() => validateAccountCenterSpaConfig(valid)).not.toThrow();
  });

  it("allows HTTP redirectUri outside localhost only when allowInsecureHttp is true", () => {
    const denied = createConfig(false);
    denied.casdoor.authorizationEndpoint = "https://casdoor.example.com/login/oauth/authorize";
    denied.casdoor.redirectUri = "http://192.168.3.80:3001/login/callback";
    expect(() => validateAccountCenterSpaConfig(denied)).toThrow(
      "redirectUri must use HTTPS outside localhost",
    );

    const localhostHttp = createConfig(false);
    localhostHttp.casdoor.authorizationEndpoint = "https://casdoor.example.com/login/oauth/authorize";
    localhostHttp.casdoor.redirectUri = "http://localhost:3001/login/callback";
    expect(() => validateAccountCenterSpaConfig(localhostHttp)).not.toThrow();

    const allowed = createConfig(true);
    allowed.casdoor.redirectUri = "http://192.168.3.80:3001/login/callback";
    expect(() => validateAccountCenterSpaConfig(allowed)).not.toThrow();
  });

  it("rejects non-HTTP protocols for redirectUri even when allowInsecureHttp is true", () => {
    const config = createConfig(true);
    config.casdoor.redirectUri = "javascript:alert(1)";
    expect(() => validateAccountCenterSpaConfig(config)).toThrow(
      "redirectUri must use HTTP or HTTPS",
    );
  });

  it("allows omitting tokenEndpoint and resolves to the Gateway OAuth token proxy", () => {
    const omitted = createConfig(true);
    delete omitted.casdoor.tokenEndpoint;
    expect(() => validateAccountCenterSpaConfig(omitted)).not.toThrow();
    expect(resolveTokenEndpoint(omitted)).toBe("/gateway/v1/auth/oauth/token");

    expect(
      resolveTokenEndpoint({
        casdoor: {},
        gateway: { baseUrl: "/gateway/" },
      }),
    ).toBe("/gateway/v1/auth/oauth/token");

    expect(
      resolveTokenEndpoint({
        casdoor: { tokenEndpoint: "/custom/token" },
        gateway: { baseUrl: "/gateway" },
      }),
    ).toBe("/custom/token");
  });

  it("allows omitting tokenEndpoint when session.exchangeCode is provided", () => {
    const config = createConfig(true);
    config.casdoor.tokenEndpoint = "";
    expect(() => validateAccountCenterSpaConfig(config)).toThrow(
      "tokenEndpoint must use a same-origin rewrite path",
    );

    config.session = {
      exchangeCode: async () => ({ mode: "external" }),
    };
    expect(() => validateAccountCenterSpaConfig(config)).not.toThrow();
  });

  it("resolves storageKey and disableRefreshToken defaults per tenant configuration", () => {
    expect(resolveStorageKey({ casdoor: { clientId: "spa-client" } })).toBe(
      "account-center:spa-client",
    );
    expect(
      resolveStorageKey({ casdoor: { clientId: "spa-client", organization: "acme" } }),
    ).toBe("account-center:spa-client:acme");
    expect(
      resolveStorageKey({
        storageKey: "custom-ns",
        casdoor: { clientId: "spa-client", organization: "acme" },
      }),
    ).toBe("custom-ns");

    expect(isRefreshTokenDisabled({})).toBe(false);
    expect(isRefreshTokenDisabled({ organization: "acme" })).toBe(true);
    expect(isRefreshTokenDisabled({ organization: "acme", disableRefreshToken: false })).toBe(false);
    expect(isRefreshTokenDisabled({ disableRefreshToken: true })).toBe(true);
  });
});
