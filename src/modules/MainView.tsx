import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  defaultSettings,
  TTElement,
  getMasterVolumeStorage,
  getTimeTableStorage,
  setMasterVolumeStorage,
  setTimeTableStorage,
} from "./DefaultSetting";
import { CardTimeSwitch, GRID_COLUMNS } from "./CardTimeSwitch";
import { DialogSelectVoice } from "./DialogSelectVoice";
import { AutostartSwitch } from "./AutostartSwitch";
import { SoundFilesProvider } from "./SoundFiles";
import { useTokens } from "../theme";

import Box from "@mui/material/Box";
import Slider from "@mui/material/Slider";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import VolumeUp from "@mui/icons-material/VolumeUp";

// Fixed 720x480 window: 56px top bar, 32px column header, the rest for rows.
const TOP_BAR = 56;
const HEADER = 32;

export const MainView = () => {
  const t = useTokens();

  const [masterVolume, setMasterVolume] = useState<number>(
    () => getMasterVolumeStorage() ?? defaultSettings.master_volume,
  );

  const [timeTable, setTimeTable] = useState<TTElement[]>(() => {
    const stored = getTimeTableStorage();
    if (stored !== null) return stored;
    // The stored table must exist before rows start writing to it.
    setTimeTableStorage(defaultSettings.time_table);
    return defaultSettings.time_table;
  });

  useEffect(() => {
    invoke("set_master_volume", { volume: masterVolume });
    setMasterVolumeStorage(masterVolume);
  }, [masterVolume]);

  const activeHours = timeTable.filter((row) => row.active).length;

  const headerCell = { fontSize: 13, fontWeight: 500, color: t.textMuted };

  return (
    <SoundFilesProvider>
      <Box sx={{ height: "100vh", display: "flex", flexDirection: "column", bgcolor: t.bg }}>
        {/* Top bar */}
        <Box
          sx={{
            height: TOP_BAR,
            flex: "none",
            display: "flex",
            alignItems: "center",
            gap: 2,
            px: 2,
            bgcolor: t.surface,
            borderBottom: `1px solid ${t.divider}`,
          }}
        >
          <VolumeUp sx={{ fontSize: 20, color: t.textMuted }} />
          <Typography sx={{ fontSize: 14, color: t.text, whiteSpace: "nowrap" }}>
            全体の音量
          </Typography>
          <Slider
            size="medium"
            sx={{ width: 200, flex: "none" }}
            aria-label="全体の音量"
            value={masterVolume}
            onChange={(_, v) => setMasterVolume(v as number)}
            step={5}
          />
          <Typography
            sx={{ fontSize: 13, width: 28, textAlign: "right", fontVariantNumeric: "tabular-nums", color: t.text }}
          >
            {masterVolume}
          </Typography>
          <Typography
            sx={{ fontSize: 13, color: t.textMuted, ml: "auto", whiteSpace: "nowrap" }}
            aria-live="polite"
          >
            <Box component="span" sx={{ color: t.text, fontWeight: 600 }}>
              {activeHours}
            </Box>{" "}
            時間で鳴る
          </Typography>
          <Box
            sx={{
              ml: 1,
              pl: 3,
              height: 24,
              display: "flex",
              alignItems: "center",
              borderLeft: `1px solid ${t.divider}`,
            }}
          >
            <AutostartSwitch />
          </Box>
        </Box>

        {/* Column header */}
        <Box
          className="scroll"
          sx={{ height: HEADER, flex: "none", overflowY: "hidden !important", bgcolor: t.surface }}
        >
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: GRID_COLUMNS,
              alignItems: "center",
              height: HEADER,
              px: 2,
              borderBottom: `1px solid ${t.divider}`,
              ...headerCell,
            }}
          >
            <span />
            <span />
            <span>時刻</span>
            <Tooltip title="時報の前に 3 回鳴らす">
              <span style={{ textAlign: "center" }}>ピッ音</span>
            </Tooltip>
            <Box sx={{ display: "flex", alignItems: "center", pr: 3 }}>
              <span>声</span>
              <Box sx={{ ml: "auto" }}>
                <DialogSelectVoice timeTable={timeTable} setTimeTable={setTimeTable} />
              </Box>
            </Box>
            <span>音量</span>
          </Box>
        </Box>

        {/* Rows */}
        <Box className="scroll" sx={{ flex: 1, minHeight: 0 }} role="list" aria-label="時刻ごとの設定">
          {timeTable.map((row, index) => (
            <CardTimeSwitch
              key={row.time}
              timeTable={timeTable}
              setTimeTable={setTimeTable}
              index={index}
            />
          ))}
        </Box>
      </Box>
    </SoundFilesProvider>
  );
};
