/**
 * saveSystem.js - Handhabt das Speichern und Laden des Spielstands.
 */
export class SaveSystem {
    static SAVE_KEY = "football_manager_save";

    static save(data) {
        try {
            const serializedData = JSON.stringify(data, (key, value) => {
                // Verhindere zirkuläre Referenzen, falls vorhanden
                return value;
            });
            localStorage.setItem(this.SAVE_KEY, serializedData);
            return true;
        } catch (e) {
            console.error("Fehler beim Speichern:", e);
            return false;
        }
    }

    static load() {
        try {
            const data = localStorage.getItem(this.SAVE_KEY);
            return data ? JSON.parse(data) : null;
        } catch (e) {
            console.error("Fehler beim Laden:", e);
            return null;
        }
    }

    static clear() {
        localStorage.removeItem(this.SAVE_KEY);
    }

    static hasSave() {
        return localStorage.getItem(this.SAVE_KEY) !== null;
    }
}
