import { Utils } from "./utils.js";
import { debugPrint } from "./runtime.js";
export class GameSettings {
    static default() {
        return new GameSettings(4, 0, true, true);
    }
    static fromJson(savedGameSettings) {
        const mouseSensitivity = Utils.numberOrConstant(savedGameSettings.mouseSensitivity, 1);
        const frameDelay = Utils.numberOrConstant(savedGameSettings.frameDelay, 0);
        const isMusicEnabled = savedGameSettings.isMusicEnabled ?? true;
        const isSoundEnabled = savedGameSettings.isSoundEnabled ?? true;
        return new GameSettings(mouseSensitivity, frameDelay, isMusicEnabled, isSoundEnabled);
    }
    constructor(mouseSensitivity, frameDelay, isMusicEnabled, isSoundEnabled) {
        this.mouseSensitivity = mouseSensitivity;
        this.frameDelay = frameDelay;
        this.isMusicEnabled = isMusicEnabled;
        this.isSoundEnabled = isSoundEnabled;
    }
    save() {
        const serializedGameSettings = JSON.stringify(this);
        debugPrint(serializedGameSettings);
        window.localStorage.setItem(GameSettings.databaseKey, serializedGameSettings);
    }
    static loadOrDefault() {
        const savedGameSettingsJson = window.localStorage.getItem(GameSettings.databaseKey);
        var savedGameSettings = null;
        if (savedGameSettingsJson != null) {
            savedGameSettings = JSON.parse(savedGameSettingsJson);
        }
        const gameSettings = savedGameSettings != null ? GameSettings.fromJson(savedGameSettings) : GameSettings.default();
        return gameSettings;
    }
}
GameSettings.databaseKey = "GameSettings";
