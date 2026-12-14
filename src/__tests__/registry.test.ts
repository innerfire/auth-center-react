import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");

describe("shadcn / jolio UnoCSS & Tailwind registry", () => {
  it("declares valid registry.json block metadata and files", () => {
    const registryPath = path.join(ROOT, "registry.json");
    const registry = JSON.parse(fs.readFileSync(registryPath, "utf8")) as {
      items: Array<{
        name: string;
        type: string;
        dependencies: string[];
        registryDependencies: string[];
        files: Array<{ path: string; type: string }>;
      }>;
    };

    const block = registry.items.find((item) => item.name === "account-center");
    expect(block).toBeDefined();
    expect(block?.type).toBe("registry:block");
    expect(block?.dependencies).toEqual(["@innerfire/auth-center-react", "lucide-react"]);
    expect(block?.registryDependencies).toEqual([
      "button",
      "dialog",
      "popover",
      "drawer",
      "input",
      "label",
      "avatar",
    ]);
    expect(block?.files.length).toBeGreaterThanOrEqual(5);

    for (const file of block?.files ?? []) {
      const absPath = path.join(ROOT, file.path);
      expect(fs.existsSync(absPath)).toBe(true);
      const source = fs.readFileSync(absPath, "utf8");
      // Must stay free of AntD, styled-components, hardcoded hex colors, and Tailwind-v4-only shorthands
      expect(source).not.toMatch(/\bantd\b|@ant-design|styled-components/i);
      expect(source).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(source).not.toMatch(/outline-hidden|ring-3|origin-\(--|w-\(--|bg-\(--|data-ending-style:|in-data-\[/);
    }
  });
});
