import { useEffect, useState } from "react";
import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";

// The OS registration is the source of truth: the switch shows what the OS
// reports after every change, not what the user clicked.
export const AutostartSwitch = () => {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    isEnabled()
      .then(setEnabled)
      .catch((e) => console.error("autostart: cannot read", e));
  }, []);

  const handleChange = async (_: unknown, checked: boolean) => {
    try {
      await (checked ? enable() : disable());
    } catch (e) {
      console.error("autostart: cannot change", e);
    }
    setEnabled(await isEnabled().catch(() => null));
  };

  return (
    <FormControlLabel
      control={
        <Switch
          size="small"
          checked={enabled ?? false}
          disabled={enabled === null}
          onChange={handleChange}
          inputProps={{ "aria-label": "OS ログイン時に起動" }}
        />
      }
      label="OS ログイン時に起動"
      componentsProps={{ typography: { fontSize: 13 } }}
    />
  );
};
