// The Develop panel: what profile the open photo carries, the profile it is
// read with, and adding a profile of your own.

import type { Controller } from "./controller";
import { profileGroups, isConvertible, type Translate } from "./menu";
import { COLOUR_CODES, UNNAMED_PROFILE, describeEmbedded, type EmbeddedDescription } from "./resolver";
import { React, api } from "./rt";
import type { CatalogPhoto, SafelightAPI } from "./safelight";
import { EMBEDDED, valueOf } from "./tokens";

export const NOTE_CLASS = "input-colour-profiles-note";

/** Core panels in the same dock pad their body px-3 py-3. */
const BODY_PADDING = 12;

/** Inline sizes escape core's Larger text rule, so the note is sized here. */
export function panelCss(t: SafelightAPI["ui"]["tokens"]): string {
  return `:where(.${NOTE_CLASS}) { padding: ${BODY_PADDING}px; font-size: 11px; color: ${t.textMuted}; }
html.sl-larger-text .${NOTE_CLASS} { font-size: 13px !important; line-height: 1.45 !important; }
`;
}

export function useController(controller: Controller): number {
  return React.useSyncExternalStore(controller.subscribe, controller.revision);
}

/** What the open photo's file carries, read once per photo. */
function useEmbedded(photo: CatalogPhoto | undefined): EmbeddedDescription | null {
  const [found, setFound] = React.useState<{ id: string; description: EmbeddedDescription } | null>(null);
  const id = photo?.id;
  React.useEffect(() => {
    if (!photo?.fileHandle || !isConvertible(photo.filename)) return;
    let live = true;
    photo.fileHandle
      .getFile()
      .then(describeEmbedded)
      .then((description) => live && setFound({ id: photo.id, description }))
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return found && found.id === id ? found.description : null;
}

/** A profile's own name as it is; the names this extension gives, translated. */
function shownName(name: string, t: Translate): string {
  return name === COLOUR_CODES || name === UNNAMED_PROFILE ? t(name) : name;
}

export function embeddedLabel(embedded: EmbeddedDescription | null, untaggedLabel: string, t: Translate): string {
  if (!embedded) return t("Embedded profile");
  if (embedded.kind === "none") return t("No profile: read as {profile}", { profile: untaggedLabel });
  return t("Embedded: {profile}", { profile: shownName(embedded.name, t) });
}

export function InputProfilePanel({ controller }: { controller: Controller }) {
  useController(controller);
  const { Select, Button, Field, Stack, Row, alertDialog, confirmDialog } = api.ui;
  const photo = api.catalog.useActivePhoto();
  const embedded = useEmbedded(photo);
  const t = api.i18n.useT();
  const note = (text: string) => <div className={NOTE_CLASS}>{text}</div>;

  if (!photo) return note(t("No photo is open."));
  if (!isConvertible(photo.filename)) return note(t("RAW photos take their colour from the camera, not from a profile."));

  const value = valueOf(photo.inputProfile);
  const entries = controller.entries();
  const untaggedLabel = controller.library.get(controller.untagged())?.label ?? "sRGB";
  const groups = profileGroups(entries, embeddedLabel(embedded, untaggedLabel, t), value, t);
  const selected = entries.find((e) => e.id === value);
  const unsupported = embedded?.kind === "unsupported";
  const missing = value !== EMBEDDED && !selected;

  const hint = unsupported
    ? t("{profile}: {reason} Safelight's standard decode shows this photo.", {
        profile: shownName(embedded.name, t),
        reason: t(embedded.reason),
      })
    : missing
      ? t("Missing profile: it was removed, so the embedded profile is used.")
      : undefined;

  async function add() {
    const file = await api.presets.pickFile(".icc,.icm");
    if (!file) return;
    const added = await controller.addFromFile(file);
    if (!added.ok) {
      await alertDialog({ title: t("Couldn't add this profile"), message: t(added.error) });
      return;
    }
    if (photo) await controller.assign([photo.id], added.entry.id);
  }

  async function remove() {
    if (!selected?.user) return;
    const sure = await confirmDialog({
      title: t("Remove {profile}?", { profile: selected.label }),
      message: t("Photos given this profile go back to their embedded profile."),
      confirmLabel: t("Remove"),
      variant: "danger",
    });
    if (sure) controller.remove(selected.id);
  }

  return (
    <div style={{ padding: BODY_PADDING }}>
      <Stack gap={8}>
        <Field label={t("Input profile")}>
          <Select
            value={value}
            title={hint}
            groups={groups}
            disabled={unsupported}
            ariaLabel={t("Input profile")}
            onChange={(next) => void controller.assign([photo.id], next)}
          />
        </Field>
        <Row gap={6}>
          <Button size="sm" variant="secondary" onClick={() => void add()}>
            {t("Add profile…")}
          </Button>
          {selected?.user ? (
            <Button size="sm" variant="ghost" onClick={() => void remove()}>
              {t("Remove")}
            </Button>
          ) : null}
        </Row>
      </Stack>
    </div>
  );
}
