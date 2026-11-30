import * as React from "react";
import { invoke } from "@tauri-apps/api/core";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import ListSubheader from "@mui/material/ListSubheader";
import MenuItem from "@mui/material/MenuItem";
import Select, { SelectChangeEvent } from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import FolderOpen from "@mui/icons-material/FolderOpen";
import MusicNote from "@mui/icons-material/MusicNote";
import PlayArrow from "@mui/icons-material/PlayArrow";
import WarningAmber from "@mui/icons-material/WarningAmber";

import { voices } from "./Voices";
import { CHOOSE_FILE, FILE_PREFIX, fileName, isFileVoice, useSoundFiles } from "./SoundFiles";
import { TTElement, setTimeTableStorage } from "./DefaultSetting";
import { useTokens } from "../theme";

// switch | play | time | pip | voice | volume. Shared with the column header.
export const GRID_COLUMNS = "64px 48px 64px 72px 208px 1fr";
// 42px leaves a third of the tenth row visible, so the list reads as scrollable.
const ROW_HEIGHT = 42;

export type CardProps = {
  timeTable: TTElement[];
  setTimeTable: React.Dispatch<TTElement[]>;
  index: number;
};

export const CardTimeSwitch = ({ timeTable, setTimeTable, index }: CardProps) => {
  const t = useTokens();
  const row = timeTable[index];
  const hour = row.time / 100;
  const { files, loaded, choose } = useSoundFiles();
  const fileKnown = isFileVoice(row.voice) && files.includes(fileName(row.voice));
  const missingFile = loaded && isFileVoice(row.voice) && !fileKnown;

  React.useEffect(() => {
    invoke("set_table_row", { row: { ...row } });
  }, [timeTable]);

  const update = (patch: Partial<TTElement>) => {
    const next = [...timeTable];
    next[index] = { ...row, ...patch };
    setTimeTable(next);
    setTimeTableStorage(next);
  };

  const onVoiceChange = async (event: SelectChangeEvent) => {
    const value = event.target.value;
    if (value !== CHOOSE_FILE) {
      update({ voice: value });
      return;
    }
    const chosen = await choose();
    if (chosen !== null) update({ voice: chosen });
  };

  const play = () =>
    invoke("play", { voice: row.voice, index: hour, effect: row.effect, volume: row.volume });

  const textColor = row.active ? t.text : t.textOff;

  const renderVoice = (value: string) => {
    if (!isFileVoice(value)) {
      return voices.find((v) => v.value === value)?.label ?? value;
    }
    return (
      <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 0.5, minWidth: 0 }}>
        {missingFile ? (
          <WarningAmber sx={{ fontSize: 16, color: t.error }} />
        ) : (
          <MusicNote sx={{ fontSize: 16 }} />
        )}
        <Box
          component="span"
          sx={{ overflow: "hidden", textOverflow: "ellipsis", color: missingFile ? t.error : undefined }}
        >
          {missingFile ? `${fileName(value)}(見つかりません)` : fileName(value)}
        </Box>
      </Box>
    );
  };

  return (
    <Box
      role="listitem"
      aria-label={`${hour}時`}
      sx={{
        display: "grid",
        gridTemplateColumns: GRID_COLUMNS,
        alignItems: "center",
        height: ROW_HEIGHT,
        px: 2,
        bgcolor: row.active ? t.surface : t.offRow,
        borderBottom: `1px solid ${t.divider}`,
        // State is shown by the switch, this bar and the text weight, not by color alone.
        boxShadow: row.active ? `inset 3px 0 0 ${t.primary}` : "none",
        color: textColor,
      }}
    >
      <Box>
        <Switch
          checked={row.active}
          onChange={() => update({ active: !row.active })}
          inputProps={{ "aria-label": `${hour}時に鳴らす` }}
        />
      </Box>

      <Box>
        <Tooltip title="試聴">
          <IconButton size="small" aria-label={`${hour}時の時報を試聴`} onClick={play} sx={{ color: textColor }}>
            <PlayArrow fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>

      <Typography
        sx={{
          fontSize: 15,
          fontWeight: row.active ? 600 : 400,
          fontVariantNumeric: "tabular-nums",
          color: textColor,
        }}
      >
        {hour}時
      </Typography>

      <Box sx={{ textAlign: "center" }}>
        <Checkbox
          checked={row.effect}
          onChange={(e) => update({ effect: e.target.checked })}
          inputProps={{ "aria-label": `${hour}時の前にピッ音を鳴らす` }}
          sx={{ "&.Mui-checked": { color: row.active ? t.primary : t.textOff } }}
        />
      </Box>

      <Box>
        <Select
          value={row.voice}
          onChange={onVoiceChange}
          renderValue={renderVoice}
          error={missingFile}
          inputProps={{ "aria-label": `${hour}時の声` }}
          sx={{
            width: 184,
            height: 32,
            fontSize: 14,
            color: row.active ? t.text : t.textMuted,
          }}
          MenuProps={{ PaperProps: { sx: { maxHeight: 360 } } }}
        >
          {voices.map((v) => (
            <MenuItem key={v.value} value={v.value} dense>
              {v.label}
            </MenuItem>
          ))}
          <Divider />
          {files.length > 0 && <ListSubheader sx={{ lineHeight: "32px" }}>自分のファイル</ListSubheader>}
          {files.map((name) => (
            <MenuItem key={name} value={FILE_PREFIX + name} dense>
              <MusicNote sx={{ fontSize: 16, mr: 1 }} />
              {name}
            </MenuItem>
          ))}
          {isFileVoice(row.voice) && !fileKnown && (
            <MenuItem value={row.voice} disabled dense>
              {fileName(row.voice)}(見つかりません)
            </MenuItem>
          )}
          <MenuItem value={CHOOSE_FILE} dense>
            <FolderOpen sx={{ fontSize: 16, mr: 1 }} />
            {files.length > 0 ? "別のファイルを選ぶ…" : "ファイルを選ぶ…"}
          </MenuItem>
        </Select>
      </Box>

      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
        <Slider
          // Controls on rows that do not chime recede to gray.
          sx={{ flex: 1, minWidth: 0, color: row.active ? t.primary : t.textOff }}
          aria-label={`${hour}時の音量`}
          value={row.volume}
          onChange={(_, v) => update({ volume: v as number })}
          step={5}
        />
        <Typography
          sx={{ fontSize: 13, width: 32, textAlign: "right", fontVariantNumeric: "tabular-nums", color: t.textMuted }}
        >
          {row.volume}
        </Typography>
      </Box>
    </Box>
  );
};
