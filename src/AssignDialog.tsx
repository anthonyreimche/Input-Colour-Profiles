// "Assign input profile…" from the Library's right-click menu: one profile for
// every targeted photo, in core's dialogue card.

import type { Controller } from "./controller";
import { profileGroups } from "./menu";
import { useController } from "./Panel";
import { React, api } from "./rt";
import type { DialogContentProps } from "./safelight";
import { EMBEDDED } from "./tokens";

interface AssignDialogProps extends DialogContentProps {
  controller: Controller;
  ids: string[];
}

function AssignDialog({ controller, ids, close }: AssignDialogProps) {
  useController(controller);
  const [value, setValue] = React.useState(EMBEDDED);
  const { Select, Button } = api.ui;
  const { Dialog } = api.components;
  const t = api.i18n.useT();

  async function apply() {
    await controller.assign(ids, value);
    close();
  }

  return (
    <Dialog
      title={t("Input profile for {count} photos", { count: ids.length })}
      onClose={close}
      onSubmit={() => void apply()}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            {t("Cancel")}
          </Button>
          <Button variant="primary" onClick={() => void apply()}>
            {t("Assign")}
          </Button>
        </>
      }
    >
      <Select
        value={value}
        groups={profileGroups(controller.entries(), t("Embedded profile"), value, t)}
        ariaLabel={t("Input profile")}
        onChange={setValue}
      />
    </Dialog>
  );
}

export function openAssignDialog(controller: Controller, ids: string[]): void {
  if (!ids.length) return;
  api.ui.openDialog(({ close }) => <AssignDialog controller={controller} ids={ids} close={close} />);
}
