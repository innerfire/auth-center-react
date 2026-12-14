// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createEncryptedStateStorage } from "../spa/encrypted-storage";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("crypto", webcrypto);
});

describe("encrypted Zustand storage", () => {
  it("persists ciphertext instead of plaintext tokens and decrypts it", async () => {
    const storage = createEncryptedStateStorage("test-vault");
    const value = JSON.stringify({ state: { tokens: { accessToken: "secret-access-token" } } });

    await storage.setItem("ignored", value);

    const raw = localStorage.getItem("account-center:cipher:test-vault");
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("secret-access-token");
    await expect(storage.getItem("ignored")).resolves.toBe(value);
  });

  it("removes unreadable ciphertext without exposing it", async () => {
    localStorage.setItem("account-center:cipher:broken-vault", "not-json");
    const storage = createEncryptedStateStorage("broken-vault");
    await expect(storage.getItem("ignored")).resolves.toBeNull();
    expect(localStorage.getItem("account-center:cipher:broken-vault")).toBeNull();
  });

  it("gracefully falls back to plain storage in HTTP / non-secure contexts without subtle crypto", async () => {
    // Simulate non-secure HTTP context where window.crypto.subtle is undefined
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => webcrypto.getRandomValues(bytes),
      subtle: undefined,
    });

    const storage = createEncryptedStateStorage("http-vault");
    const value = JSON.stringify({ state: { tokens: { accessToken: "http-access-token" } } });

    // Should succeed without throwing "Cannot read properties of undefined (reading 'generateKey')"
    await expect(storage.setItem("ignored", value)).resolves.toBeUndefined();

    // Stored as version 0 record
    const raw = localStorage.getItem("account-center:cipher:http-vault");
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!);
    expect(parsed.version).toBe(0);
    expect(parsed.raw).toBe(value);

    // Can read it back
    await expect(storage.getItem("ignored")).resolves.toBe(value);

    // Can remove it
    await storage.removeItem("ignored");
    expect(localStorage.getItem("account-center:cipher:http-vault")).toBeNull();
  });
});
