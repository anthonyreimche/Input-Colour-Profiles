// The README names what's on screen. Core names an extension's only panel and
// its Preferences section after the extension.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import manifest from "../safelight.json";

const README = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "README.md"), "utf8");

describe("README", () => {
  it("calls the panel by the name its header shows", () => {
    expect(README).not.toMatch(/Input Profile\*\* panel/);
    expect(README).toContain(`**${manifest.name}** panel`);
  });

  it("gives the Preferences path as the section is titled", () => {
    expect(README).toContain(`Preferences ▸ Extensions ▸ ${manifest.name} ▸`);
  });
});
