// A stand-in Safelight API for unit tests, over real React. It has only what
// this extension uses: reading any other member throws, naming it, so a test
// shows what to add here when the extension starts using more.
//
// The catalogue is a small store of photos, one of them open; setInputProfile
// writes the token onto it, as Safelight does. Core's Select is a native
// <select>, so tests drive it with user-event. ui.openDialog mounts into
// DialogLayer, and Dialog takes Escape and Enter as core's does.

import * as React from "react";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createPortal } from "react-dom";
import type {
  ButtonProps,
  CatalogPhoto,
  DialogContentProps,
  DialogProps,
  FieldProps,
  GridMenuItemContribution,
  PanelContribution,
  RowProps,
  SafelightAPI,
  SelectProps,
  SettingsContribution,
  StackProps,
  StylesheetContribution,
} from "../../src/safelight";
import { EXTENSION_ID } from "../../src/controller";

type Resolver = Parameters<SafelightAPI["develop"]["registerInputProfiles"]>[0];

type FakeMembers = Pick<
  SafelightAPI,
  | "version"
  | "extensionId"
  | "react"
  | "reactDom"
  | "settings"
  | "registerPanel"
  | "registerSettings"
  | "registerGridMenuItem"
  | "registerStylesheet"
  | "i18n"
> & {
  develop: Pick<SafelightAPI["develop"], "registerInputProfiles" | "invalidateInputProfiles">;
  catalog: Pick<SafelightAPI["catalog"], "useActivePhoto" | "setInputProfile">;
  stores: { useCatalogStore: { getState(): { photos: CatalogPhoto[] } } };
  presets: Pick<SafelightAPI["presets"], "pickFile">;
  ui: Pick<
    SafelightAPI["ui"],
    "Select" | "Button" | "Field" | "Stack" | "Row" | "tokens" | "alertDialog" | "confirmDialog" | "onEscape" | "openDialog"
  >;
  components: Pick<SafelightAPI["components"], "Dialog">;
};

export interface OpenedDialog {
  id: number;
  component: React.ComponentType<DialogContentProps>;
  close(): void;
}

export interface Rig {
  api: SafelightAPI;
  panels: PanelContribution[];
  settingsSections: SettingsContribution[];
  menuItems: GridMenuItemContribution[];
  /** Dialogues open through ui.openDialog, newest last. */
  dialogs: OpenedDialog[];
  stylesheets: StylesheetContribution[];
  resolvers: Resolver[];
  invalidations: number;
  /** setInputProfile calls, in order. */
  assigned: { ids: string[]; token: string | null }[];
  alerts: string[];
  /** Handlers registered through ui.onEscape, newest last. */
  escapeHandlers: (() => void)[];
  /** Escape goes to the newest taker, as core does. */
  pressEscape(): void;
  /** What the next confirmDialog answers. */
  confirmAnswer: boolean;
  /** What the next pickFile gives. */
  nextFile: File | null;
  setPhotos(photos: Partial<CatalogPhoto>[], activeId?: string): void;
  photo(id: string): CatalogPhoto | undefined;
  /** Change a setting as another window would. */
  setSettingElsewhere(key: string, value: unknown): void;
  /** Renders the open dialogues, as core's dialogue host does. */
  DialogLayer: React.ComponentType;
  /** Every key the extension asked api.i18n for, in any language. */
  asked: Set<string>;
}

/** A locale file's entry: text, or plural forms picked by `count`. */
export type Message = string | Readonly<Record<string, string>>;

/** The English plural forms the extension ships, which core reads as it reads any language's. */
const ENGLISH: Readonly<Record<string, Message>> = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "locales", "en.json"), "utf8"),
);

/** Fills `{name}` placeholders and picks a plural form by `count`, the way core does. */
function format(message: Message, language: string, values?: Readonly<Record<string, string | number>>): string {
  const count = values?.count;
  const text =
    typeof message === "string"
      ? message
      : (message[`=${count}`] ??
        message[new Intl.PluralRules(language).select(typeof count === "number" ? count : 0)] ??
        message.other);
  return text.replace(/\{(\w+)\}/g, (token, name: string) => (values?.[name] === undefined ? token : String(values[name])));
}

const TOKENS = new Proxy({}, { get: (_, key) => `var(--${String(key)})` }) as SafelightAPI["ui"]["tokens"];

function Select({ value, onChange, options, groups, disabled, ariaLabel, title }: SelectProps) {
  const items = groups ? groups.flatMap((g) => g.items) : (options ?? []);
  return React.createElement(
    "select",
    { value, disabled, title, "aria-label": ariaLabel, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) },
    items.map((o) => React.createElement("option", { key: o.value, value: o.value, disabled: o.disabled }, o.label)),
  );
}

const Button = ({ variant: _v, size: _s, active: _a, full: _f, ...rest }: ButtonProps) => React.createElement("button", rest);
const Field = ({ label, hint, children }: FieldProps) =>
  React.createElement("label", null, label, children, hint ? React.createElement("small", null, hint) : null);
const Stack = ({ children }: StackProps) => React.createElement("div", null, children);
const Row = ({ children }: RowProps) => React.createElement("div", null, children);

export function fakeApi({
  language = "en",
  messages = {} as Readonly<Record<string, Message>>,
} = {}): Rig {
  const asked = new Set<string>();
  const t = (key: string, values?: Readonly<Record<string, string | number>>): string => {
    asked.add(key);
    const own = messages[key];
    return own !== undefined ? format(own, language, values) : format(ENGLISH[key] ?? key, "en", values);
  };
  const settings = new Map<string, unknown>();
  const settingListeners = new Set<(key: string, value: unknown) => void>();
  let photos: CatalogPhoto[] = [];
  let activeId: string | undefined;
  const photoListeners = new Set<() => void>();
  const emitPhotos = () => photoListeners.forEach((l) => l());

  const rig: Rig = {
    api: undefined as unknown as SafelightAPI,
    panels: [],
    settingsSections: [],
    menuItems: [],
    dialogs: [],
    stylesheets: [],
    resolvers: [],
    invalidations: 0,
    assigned: [],
    alerts: [],
    escapeHandlers: [],
    pressEscape() {
      rig.escapeHandlers.at(-1)?.();
    },
    confirmAnswer: true,
    nextFile: null,
    setPhotos(next, id) {
      photos = next.map((p, i) => ({ id: `p${i}`, filename: `photo${i}.jpg`, fileHandle: null, ...p }) as CatalogPhoto);
      activeId = id ?? photos[0]?.id;
      emitPhotos();
    },
    photo: (id) => photos.find((p) => p.id === id),
    setSettingElsewhere(key, value) {
      settings.set(key, value);
      settingListeners.forEach((l) => l(key, value));
    },
    DialogLayer,
    asked,
  };

  const dialogListeners = new Set<() => void>();
  let nextDialogId = 0;

  function openDialog(component: React.ComponentType<DialogContentProps>): () => void {
    const id = nextDialogId++;
    const close = () => {
      rig.dialogs = rig.dialogs.filter((d) => d.id !== id);
      dialogListeners.forEach((l) => l());
    };
    rig.dialogs = [...rig.dialogs, { id, component, close }];
    dialogListeners.forEach((l) => l());
    return close;
  }

  function DialogLayer() {
    const open = React.useSyncExternalStore(
      (l) => {
        dialogListeners.add(l);
        return () => void dialogListeners.delete(l);
      },
      () => rig.dialogs,
    );
    return React.createElement(
      React.Fragment,
      null,
      open.map((d) => React.createElement(d.component, { key: d.id, close: d.close })),
    );
  }

  function Dialog({ title, onClose, onSubmit, footer, children }: DialogProps) {
    React.useEffect(() => members.ui.onEscape(onClose), [onClose]);
    const onKeyDown = (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) onSubmit?.();
    };
    return createPortal(
      React.createElement(
        "div",
        { role: "dialog", "aria-modal": true, "aria-label": typeof title === "string" ? title : undefined, onKeyDown },
        React.createElement("h2", null, title),
        children,
        footer,
      ),
      document.body,
    );
  }

  function useActivePhoto(): CatalogPhoto | undefined {
    return React.useSyncExternalStore(
      (l) => {
        photoListeners.add(l);
        return () => void photoListeners.delete(l);
      },
      () => photos.find((p) => p.id === activeId),
    );
  }

  const members: FakeMembers = {
    version: 1,
    extensionId: EXTENSION_ID,
    react: React,
    reactDom: { createPortal },
    settings: {
      get: <T,>(key: string, fallback: T) => (settings.has(key) ? (settings.get(key) as T) : fallback),
      set: (key, value) => rig.setSettingElsewhere(key, value),
      onChange(cb) {
        settingListeners.add(cb);
        return () => void settingListeners.delete(cb);
      },
    },
    registerPanel: (c) => void rig.panels.push(c),
    registerSettings: (c) => void rig.settingsSections.push(c),
    registerGridMenuItem: (c) => void rig.menuItems.push(c),
    registerStylesheet: (c) => void rig.stylesheets.push(c),
    i18n: {
      t,
      useT: () => t,
      language: () => language,
      useLanguage: () => language,
      onChange: () => () => {},
    },
    develop: {
      registerInputProfiles: (r) => void rig.resolvers.push(r),
      invalidateInputProfiles: () => void rig.invalidations++,
    },
    catalog: {
      useActivePhoto,
      async setInputProfile(ids, token) {
        rig.assigned.push({ ids, token });
        photos = photos.map((p) => (ids.includes(p.id) ? { ...p, inputProfile: token ?? undefined } : p));
        emitPhotos();
      },
    },
    stores: { useCatalogStore: { getState: () => ({ photos }) } },
    presets: { pickFile: async () => rig.nextFile },
    ui: {
      Select,
      Button,
      Field,
      Stack,
      Row,
      tokens: TOKENS,
      alertDialog: async ({ message }) => void rig.alerts.push(message),
      confirmDialog: async () => rig.confirmAnswer,
      onEscape(handler) {
        rig.escapeHandlers.push(handler);
        return () => void rig.escapeHandlers.splice(rig.escapeHandlers.indexOf(handler), 1);
      },
      openDialog,
    },
    components: { Dialog },
  };

  rig.api = new Proxy(members, {
    get(target, key) {
      if (key in target) return target[key as keyof FakeMembers];
      throw new Error(`fake api: ${String(key)} isn't implemented`);
    },
  }) as unknown as SafelightAPI;
  return rig;
}
