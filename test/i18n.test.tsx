// Input Colour Profiles in the interface's language (Safelight 3.2.11, #326).
// Its text is keyed by the English: the panel, the Library dialogue and the
// menu item read it through api.i18n, and what it registers (the panel's
// title, Preferences ▸ Input Colour Profiles) Safelight translates under the
// same keys. Profile names (sRGB, Display P3, a profile's own description)
// read the same in every language. Every locale file translates every key the
// extension shows; locales/en.json holds only the English plural forms.

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import manifest from "../safelight.json";
import { TOO_BIG } from "../src/controller";
import { activate, deactivate, PANEL_ID } from "../src/index";
import { PROFILE_ERROR } from "../src/profile";
import { COLOUR_CODES, UNNAMED_PROFILE, UNREAD_COLOUR_CODES } from "../src/resolver";
import { fakeApi, type Message, type Rig } from "./support/fake-api";
import { buildProfile, descTag, gammaCurv, jpegWith, type Xyz } from "./support/icc-builder";

const LOCALES = join(dirname(fileURLToPath(import.meta.url)), "..", "locales");
const locale = (code: string): Record<string, Message> =>
  JSON.parse(readFileSync(join(LOCALES, `${code}.json`), "utf8"));
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const forms = (message: Message): string[] => (typeof message === "string" ? [message] : Object.values(message));

const P3: readonly [Xyz, Xyz, Xyz] = [
  [0.5151, 0.241181, -0.001049],
  [0.291962, 0.692238, 0.041882],
  [0.157149, 0.066581, 0.784356],
];
const p3Jpeg = jpegWith(buildProfile({ colorants: P3, trc: gammaCurv(2.2), description: descTag("Display P3") }));
const cmykJpeg = jpegWith(buildProfile({ colorSpace: "CMYK", description: descTag("Coated FOGRA39") }));
const userIcc = buildProfile({ colorants: P3, trc: gammaCurv(1.8), description: descTag("Scanner Profile") });

const handleOf = (bytes: Uint8Array) =>
  ({ getFile: async () => new File([bytes as Uint8Array<ArrayBuffer>], "a.jpg") }) as unknown as FileSystemFileHandle;

function Panel({ rig }: { rig: Rig }) {
  const C = rig.panels.find((p) => p.id === PANEL_ID)!.component;
  return <C />;
}

function DialogHost({ rig }: { rig: Rig }) {
  const { DialogLayer } = rig;
  return <DialogLayer />;
}

const menu = () => screen.getByRole<HTMLSelectElement>("combobox");
const optionLabels = () => Array.from(menu().options, (o) => o.textContent);

afterEach(() => {
  cleanup();
  deactivate();
});

/** Every key the extension shows: what it registers, and what the panel, the
 *  menu item and the dialogue ask for in each state they have. Reasons a
 *  profile can't be read are listed whole, as the panel passes them on. */
async function shownKeys(): Promise<Set<string>> {
  const keys = new Set<string>([manifest.name, ...Object.values(PROFILE_ERROR), TOO_BIG, UNREAD_COLOUR_CODES, COLOUR_CODES, UNNAMED_PROFILE]);
  const rigs: Rig[] = [];
  const start = () => {
    const rig = fakeApi();
    activate(rig.api);
    rigs.push(rig);
    for (const p of rig.panels) keys.add(p.title);
    for (const s of rig.settingsSections) {
      if (s.title) keys.add(s.title);
      for (const f of s.fields) {
        keys.add(f.label);
        if (f.hint) keys.add(f.hint);
      }
    }
    return rig;
  };
  const user = userEvent.setup();

  for (const photos of [[], [{ filename: "DSC_0001.NEF" }], [{ fileHandle: handleOf(jpegWith(null)) }], [{ fileHandle: handleOf(cmykJpeg) }]]) {
    const rig = start();
    rig.setPhotos(photos);
    render(<Panel rig={rig} />);
    await act(async () => {});
    cleanup();
    deactivate();
  }

  const failing = start();
  failing.setPhotos([{ fileHandle: handleOf(p3Jpeg) }]);
  failing.nextFile = new File([new Uint8Array(300)], "junk.icc");
  render(<Panel rig={failing} />);
  await waitFor(() => expect(optionLabels()[0]).toBe("Embedded: Display P3"));
  await user.click(screen.getByRole("button", { name: "Add profile…" }));
  await waitFor(() => expect(failing.alerts).toHaveLength(1));
  cleanup();
  deactivate();

  const own = start();
  own.setPhotos([{ fileHandle: handleOf(p3Jpeg) }]);
  own.nextFile = new File([userIcc as Uint8Array<ArrayBuffer>], "scanner.icc");
  render(<Panel rig={own} />);
  await user.click(screen.getByRole("button", { name: "Add profile…" }));
  await user.click(await screen.findByRole("button", { name: "Remove" }));
  await waitFor(() => expect(optionLabels()).toContain("Missing profile"));
  cleanup();
  deactivate();

  const library = start();
  library.setPhotos([{}, {}]);
  render(<DialogHost rig={library} />);
  const item = library.menuItems[0];
  if (typeof item.label === "function") {
    item.label(["p0"]);
    item.label(["p0", "p1"]);
  }
  act(() => item.onClick(["p0", "p1"]));
  await act(async () => {});

  for (const rig of rigs) for (const k of rig.asked) keys.add(k);
  return keys;
}

describe("Input Colour Profiles in other languages", () => {
  it("declares the languages it ships, and needs the Safelight that reads them", () => {
    const files = readdirSync(LOCALES).map((f) => f.replace(/\.json$/, "")).sort();
    expect([...manifest.languages.available].sort()).toEqual(files);
    expect(manifest.minAppVersion).toBe("3.2.11");
  });

  it("translates every key it shows, in every language, with the same placeholders", async () => {
    const keys = [...(await shownKeys())].sort();
    expect(keys).toContain("Your profiles");
    expect(keys).toContain("Remove {profile}?");
    expect(keys).toContain("Input profile for {count} photos");
    for (const code of manifest.languages.available.filter((c) => c !== "en")) {
      const table = locale(code);
      expect(keys.filter((k) => !(k in table)), `${code} is missing`).toEqual([]);
      expect(Object.keys(table).filter((k) => !keys.includes(k)), `${code} has unused`).toEqual([]);
      for (const k of keys) for (const f of forms(table[k])) expect(placeholders(f), `${code} ${k}`).toEqual(placeholders(k));
    }
  });

  it("keeps only plural forms in English, each for a key it shows, with every form a language needs", async () => {
    const keys = await shownKeys();
    const english = locale("en");
    for (const [k, v] of Object.entries(english)) {
      expect(keys.has(k), k).toBe(true);
      expect(typeof v, k).toBe("object");
    }
    for (const code of manifest.languages.available) {
      const needed = new Intl.PluralRules(code).resolvedOptions().pluralCategories.sort();
      for (const k of Object.keys(english)) {
        const message = locale(code)[k];
        expect(typeof message === "object" && Object.keys(message).sort(), `${code} ${k}`).toEqual(needed);
      }
    }
  });

  it("draws the panel in the language in use", async () => {
    const de = locale("de");
    const rig = fakeApi({ language: "de", messages: de });
    activate(rig.api);
    rig.setPhotos([{ fileHandle: handleOf(jpegWith(null)) }]);
    render(<Panel rig={rig} />);
    await waitFor(() => expect(optionLabels()[0]).toBe("Kein Profil: gelesen als sRGB"));
    expect(screen.getByLabelText("Eingabeprofil")).toBe(menu());
    expect(screen.getByRole("button", { name: "Profil hinzufügen…" })).toBeTruthy();
  });

  it("names the Library's photos in the language's plural", () => {
    const rig = fakeApi({ language: "fr", messages: locale("fr") });
    activate(rig.api);
    rig.setPhotos([{}, {}, {}]);
    render(<DialogHost rig={rig} />);
    const item = rig.menuItems[0];
    expect(typeof item.label === "function" && item.label(["p0", "p1", "p2"])).toBe("Attribuer un profil d'entrée… (3)");
    act(() => item.onClick(["p0"]));
    expect(screen.getByRole("dialog", { name: "Profil d'entrée pour 1 photo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Attribuer" })).toBeTruthy();
  });
});
