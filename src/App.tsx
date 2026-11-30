import { useMemo } from "react";
import CssBaseline from "@mui/material/CssBaseline";
import useMediaQuery from "@mui/material/useMediaQuery";
import { ThemeProvider } from "@mui/material/styles";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Licenses } from "./modules/LicensesView";
import { MainView } from "./modules/MainView";
import { makeTheme } from "./theme";

function App() {
  const dark = useMediaQuery("(prefers-color-scheme: dark)");
  const theme = useMemo(() => makeTheme(dark ? "dark" : "light"), [dark]);
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <Routes>
          <Route path={`/`} element={<MainView />} />
          <Route path={`/licenses/`} element={<Licenses />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
