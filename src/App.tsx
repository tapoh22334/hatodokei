import { useMemo } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ThemeProvider } from "@mui/material/styles";
import { Licenses } from "./modules/LicensesView";
import { MainView } from "./modules/MainView";
import { makeTheme } from "./theme";

function App() {
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = useMemo(() => makeTheme(dark ? "dark" : "light"), [dark]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      {/* The tray opens the licenses page in its own window at /licenses/. */}
      {location.pathname.startsWith("/licenses") ? <Licenses /> : <MainView />}
    </ThemeProvider>
  );
}

export default App;
