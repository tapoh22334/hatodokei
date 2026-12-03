import { beforeEach, describe, expect, it } from "vitest";
import {
    defaultSettings,
    getMasterVolumeStorage,
    getTimeTableStorage,
    setMasterVolumeStorage,
    setTimeTableStorage,
} from "../DefaultSetting";

// Settings saved by v2.3.0 live under these exact keys. Renaming a key
// silently resets every existing user's time table.
describe("settings storage", () => {
    beforeEach(() => localStorage.clear());

    it("reads the master volume saved by v2.3.0", () => {
        localStorage.setItem("hatodokeiMasterVolume", "37");
        expect(getMasterVolumeStorage()).toBe(37);
    });

    it("reads the time table saved by v2.3.0", () => {
        const saved = [{ time: 900, active: false, effect: false, voice: "ずんだもん-ノーマル", volume: 55 }];
        localStorage.setItem("hatodokeiTimeTable2.0", JSON.stringify(saved));
        expect(getTimeTableStorage()).toEqual(saved);
    });

    it("writes back under the same keys", () => {
        setMasterVolumeStorage(12);
        setTimeTableStorage(defaultSettings.time_table);
        expect(localStorage.getItem("hatodokeiMasterVolume")).toBe("12");
        expect(JSON.parse(localStorage.getItem("hatodokeiTimeTable2.0")!)).toHaveLength(24);
    });

    it("returns null when nothing was saved, so defaults apply", () => {
        expect(getMasterVolumeStorage()).toBeNull();
        expect(getTimeTableStorage()).toBeNull();
    });
});
