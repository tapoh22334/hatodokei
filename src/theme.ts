import { createTheme, useTheme } from "@mui/material/styles";

// Color tokens for the settings window. Contrast against their backgrounds
// meets WCAG AA in both modes (see docs/design/settings-screen.md).
export const tokens = {
  light: {
    bg: "#F5F6F8",
    surface: "#FFFFFF",
    offRow: "#ECEEF1",
    primary: "#1565C0",
    onPrimary: "#FFFFFF",
    text: "#1B1F24",
    textMuted: "#5A6270",
    textOff: "#4A5260",
    divider: "#D5D9DF",
    controlBorder: "#8A919C",
    switchTrackOff: "#6B7280",
    error: "#B3261E",
  },
  dark: {
    bg: "#121417",
    surface: "#1C1F24",
    offRow: "#14161A",
    primary: "#90CAF9",
    onPrimary: "#0B1F33",
    text: "#E6E8EB",
    textMuted: "#A3AAB5",
    textOff: "#8E96A2",
    divider: "#343A42",
    controlBorder: "#7C8591",
    switchTrackOff: "#7C8591",
    error: "#F2B8B5",
  },
};

export type Tokens = (typeof tokens)["light"];

export const useTokens = (): Tokens => tokens[useTheme().palette.mode];

export const makeTheme = (mode: "light" | "dark") => {
  const t = tokens[mode];
  return createTheme({
    palette: {
      mode,
      primary: { main: t.primary, contrastText: t.onPrimary },
      error: { main: t.error },
      background: { default: t.bg, paper: t.surface },
      text: { primary: t.text, secondary: t.textMuted },
      divider: t.divider,
    },
    typography: {
      fontFamily: '"Yu Gothic UI", "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif',
      fontSize: 14,
    },
    components: {
      MuiSwitch: {
        defaultProps: { size: "small" },
        styleOverrides: {
          track: { backgroundColor: t.switchTrackOff, opacity: 1 },
        },
      },
      MuiSlider: { defaultProps: { size: "small" } },
      MuiSelect: { defaultProps: { size: "small" } },
      MuiCheckbox: { defaultProps: { size: "small" } },
      MuiOutlinedInput: {
        styleOverrides: {
          notchedOutline: { borderColor: t.controlBorder },
        },
      },
      MuiTooltip: { defaultProps: { enterDelay: 400 } },
    },
  });
};
