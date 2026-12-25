// @vitest-environment jsdom
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEncryptedStateStorage } from "../spa/encrypted-storage";

function createDeferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function createSubtleProxy(overrides: Partial<Pick<SubtleCrypto, "encrypt" | "decrypt">> = {}) {
  const real = webcrypto.subtle;
  return {
    generateKey: real.generateKey.bind(real),
    digest: real.digest.bind(real),
    encrypt: overrides.encrypt ?? real.encrypt.bind(real),
    decrypt: overrides.decrypt ?? real.decrypt.bind(real),
  };
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("crypto", webcrypto);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("encrypted storage", () => {
  it("persists ciphertext instead of plaintext tokens and decrypts it", async () => {
    const vaultName = `test-vault-${crypto.randomUUID()}`;
    const storage = createEncryptedStateStorage(vaultName);
    const value = JSON.stringify({ state: { tokens: { accessToken: "secret-access-token" } }, version: 0 });

    await storage.write(value);

    const raw = localStorage.getItem(`account-center:cipher:${vaultName}`);
    expect(raw).toBeTruthy();
    expect(raw).not.toContain("secret-access-token");
    await expect(storage.read()).resolves.toBe(value);
  });

  it("removes unreadable ciphertext without exposing it", async () => {
    const vaultName = `broken-vault-${crypto.randomUUID()}`;
    localStorage.setItem(`account-center:cipher:${vaultName}`, "not-json");
    const storage = createEncryptedStateStorage(vaultName);
    await expect(storage.read()).resolves.toBeNull();
    expect(localStorage.getItem(`account-center:cipher:${vaultName}`)).toBeNull();
  });

  it("gracefully falls back to plain storage in HTTP / non-secure contexts without subtle crypto", async () => {
    const vaultName = `http-vault-${crypto.randomUUID()}`;
    vi.stubGlobal("crypto", {
      getRandomValues: (bytes: Uint8Array) => webcrypto.getRandomValues(bytes),
      subtle: undefined,
    });

    const storage = createEncryptedStateStorage(vaultName);
    const value = JSON.stringify({ state: { tokens: { accessToken: "http-access-token" } }, version: 0 });

    await expect(storage.write(value)).resolves.toBeUndefined();

    const raw = localStorage.getItem(`account-center:cipher:${vaultName}`);
    expect(raw).toBeTruthy();
    const parsed = JSON.parse(raw!) as { version: number; raw: string };
    expect(parsed.version).toBe(0);
    expect(parsed.raw).toBe(value);

    await expect(storage.read()).resolves.toBe(value);

    await storage.remove();
    expect(localStorage.getItem(`account-center:cipher:${vaultName}`)).toBeNull();
  });

  it("loops flush() until writes appended during an in-flight write have all settled", async () => {
    const vaultName = `flush-loop-${crypto.randomUUID()}`;
    const storage = createEncryptedStateStorage(vaultName);
    // Warm up the encryption key before intercepting encrypt().
    await storage.write("warmup");

    const firstGate = createDeferred();
    const secondGate = createDeferred();
    let encryptCount = 0;

    vi.stubGlobal("crypto", {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: createSubtleProxy({
        encrypt: async (...args: Parameters<SubtleCrypto["encrypt"]>) => {
          encryptCount += 1;
          if (encryptCount === 1) await firstGate.promise;
          if (encryptCount === 2) await secondGate.promise;
          return webcrypto.subtle.encrypt(...args);
        },
      }),
    });

    const firstWrite = storage.write(JSON.stringify({ seq: 1 }));
    let flushed = false;
    const flushPromise = storage.flush().then(() => {
      flushed = true;
    });

    // Append a second write while flush() is awaiting the first write.
    const secondWrite = storage.write(JSON.stringify({ seq: 2 }));
    firstGate.resolve();
    await firstWrite;

    // flush() must still be waiting for the second write appended mid-flight.
    await Promise.resolve();
    await Promise.resolve();
    expect(flushed).toBe(false);

    secondGate.resolve();
    await Promise.all([secondWrite, flushPromise]);
    expect(flushed).toBe(true);
    expect(encryptCount).toBe(2);
    await expect(storage.read()).resolves.toBe(JSON.stringify({ seq: 2 }));
  });

  it("serializes write() before remove() so a slow write never resurrects after remove()", async () => {
    const vaultName = `write-remove-order-${crypto.randomUUID()}`;
    const storage = createEncryptedStateStorage(vaultName);
    await storage.write("warmup");

    const encryptGate = createDeferred();
    vi.stubGlobal("crypto", {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: createSubtleProxy({
        encrypt: async (...args: Parameters<SubtleCrypto["encrypt"]>) => {
          await encryptGate.promise;
          return webcrypto.subtle.encrypt(...args);
        },
      }),
    });

    const writePromise = storage.write(JSON.stringify({ seq: "stale" }));
    const removePromise = storage.remove();

    encryptGate.resolve();
    await Promise.all([writePromise, removePromise, storage.flush()]);

    expect(localStorage.getItem(`account-center:cipher:${vaultName}`)).toBeNull();
  });

  it("does not delete a newer ciphertext when an older read() fails decryption with OperationError", async () => {
    const vaultName = `stale-decrypt-error-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${vaultName}`;
    const storage = createEncryptedStateStorage(vaultName);

    const oldValue = JSON.stringify({ state: { tokens: { accessToken: "old-corrupt" } }, version: 0 });
    const newValue = JSON.stringify({ state: { tokens: { accessToken: "brand-new" } }, version: 0 });
    await storage.write(oldValue);

    const decryptGate = createDeferred();
    vi.stubGlobal("crypto", {
      getRandomValues: webcrypto.getRandomValues.bind(webcrypto),
      subtle: createSubtleProxy({
        decrypt: async () => {
          await decryptGate.promise;
          const error = new Error("decryption failed");
          error.name = "OperationError";
          throw error;
        },
      }),
    });

    const readPromise = storage.read();
    // Overwrite localStorage with fresh ciphertext while the old read() is paused.
    await storage.write(newValue);
    const newerCiphertext = localStorage.getItem(cipherKey);
    expect(newerCiphertext).toBeTruthy();

    decryptGate.resolve();
    await expect(readPromise).resolves.toBeNull();
    await storage.flush();

    // Newer ciphertext must remain intact.
    expect(localStorage.getItem(cipherKey)).toBe(newerCiphertext);

    // Restore real crypto and confirm the newer value decrypts cleanly.
    vi.stubGlobal("crypto", webcrypto);
    await expect(storage.read()).resolves.toBe(newValue);
  });

  it("preserves ciphertext when indexedDB.open fails transiently during read()", async () => {
    const vaultName = `idb-transient-${crypto.randomUUID()}`;
    const cipherKey = `account-center:cipher:${vaultName}`;
    const fakeCiphertext = JSON.stringify({ version: 1, iv: "AAAA", ciphertext: "BBBB" });
    localStorage.setItem(cipherKey, fakeCiphertext);

    const openSpy = vi.spyOn(indexedDB, "open").mockImplementation(() => {
      const request = {} as IDBOpenDBRequest;
      queueMicrotask(() => {
        request.onerror?.(new Event("error") as unknown as Parameters<NonNullable<IDBOpenDBRequest["onerror"]>>[0]);
      });
      return request;
    });

    const storage = createEncryptedStateStorage(vaultName);
    await expect(storage.read()).resolves.toBeNull();
    await storage.flush();

    expect(openSpy).toHaveBeenCalledOnce();
    expect(localStorage.getItem(cipherKey)).toBe(fakeCiphertext);
  });
});
