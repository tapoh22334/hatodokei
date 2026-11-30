#[derive(serde::Deserialize, serde::Serialize, Clone, Debug)]
#[serde(default)] // if we add new fields, give them default values when deserializing old state
pub struct TTElement {
    pub time: u32,
    pub active: bool,
    pub effect: bool,
    pub voice: String,
    pub volume: u32,
}

impl Default for TTElement {
    fn default() -> Self {
        Self {
            time: 0,
            active: true,
            effect: true,
            voice: "つくよみちゃん-れいせい".to_string(),
            volume: 100,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // The frontend sends rows that were saved by older versions. Missing fields
    // must fall back to defaults instead of failing the whole command.
    #[test]
    fn row_saved_without_newer_fields_still_deserializes() {
        let old = r#"{"time": 900, "active": false}"#;
        let row: TTElement = serde_json::from_str(old).unwrap();
        assert_eq!(row.time, 900);
        assert!(!row.active);
        assert!(row.effect);
        assert_eq!(row.voice, "つくよみちゃん-れいせい");
        assert_eq!(row.volume, 100);
    }

    #[test]
    fn current_row_round_trips() {
        let row = TTElement {
            time: 1300,
            active: true,
            effect: false,
            voice: "#ランダム".to_string(),
            volume: 40,
        };
        let back: TTElement = serde_json::from_str(&serde_json::to_string(&row).unwrap()).unwrap();
        assert_eq!(back.time, 1300);
        assert!(!back.effect);
        assert_eq!(back.voice, "#ランダム");
        assert_eq!(back.volume, 40);
    }
}
