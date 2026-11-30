import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";

// A row's voice is "file:<name>" when it plays a sound file the user chose (#14).
export const FILE_PREFIX = "file:";
export const CHOOSE_FILE = "__choose_file__";

export const isFileVoice = (voice: string) => voice.startsWith(FILE_PREFIX);
export const fileName = (voice: string) => voice.slice(FILE_PREFIX.length);

type SoundFiles = {
  files: string[];
  loaded: boolean;
  // Opens the file picker. Resolves to the new voice value, or null if the
  // user cancelled or the file was refused (the reason is shown).
  choose: () => Promise<string | null>;
};

const Context = createContext<SoundFiles>({ files: [], loaded: false, choose: async () => null });

export const useSoundFiles = () => useContext(Context);

export const SoundFilesProvider = ({ children }: { children: ReactNode }) => {
  const [files, setFiles] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    invoke<string[]>("list_sound_files")
      .then((names) => {
        setFiles(names);
        setLoaded(true);
      })
      .catch((e) => console.error("list_sound_files", e));
  }, []);

  useEffect(refresh, [refresh]);

  const choose = useCallback(async () => {
    try {
      const voice = await invoke<string | null>("choose_sound_file");
      refresh();
      return voice;
    } catch (e) {
      setError(String(e));
      return null;
    }
  }, [refresh]);

  return (
    <Context.Provider value={{ files, loaded, choose }}>
      {children}
      <Snackbar
        open={error !== null}
        autoHideDuration={8000}
        onClose={() => setError(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity="error" onClose={() => setError(null)} variant="filled">
          このファイルは使えません: {error}
        </Alert>
      </Snackbar>
    </Context.Provider>
  );
};
