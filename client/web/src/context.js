import { ThreeSceneController } from './threeSceneController.js';
import { IdleState } from './idleState.js';
import { GameData } from './gameData.js';
import { Translator } from './translator.js';
import { SoundPlayer } from './soundPlayer.js';
import { GameSettings } from './gameSettings.js';
import { debugPrint } from './runtime.js';
import { Terminal } from './terminal.js';
import { NavigationController } from './navigationController.js';
import { MinimapController } from './minimapController.js';
import { UIController } from './uiController.js';
import { EntitiesController } from './entitiesController.js';

export class Context {


    constructor(debugEnabled) {
        this.isRunning = false;
        this.translator = new Translator();
        this.canvas = document.querySelector("canvas");
        this.soundPlayer = new SoundPlayer(0.7);
        this.soundPlayer.add("com.demensdeum.flamesteeldeathmask2.step.sound.ogg");
        this.soundPlayer.add("com.demensdeum.flamesteeldeathmask2.pickup.sound.ogg");
        this.soundPlayer.add("com.demensdeum.filter-aware.sound.ogg");
        this.debugEnabled = debugEnabled;
        this.gameData = new GameData();
        this.state = new IdleState("Idle State", this);
        if (!this.canvas || this.canvas == undefined) {
            this.raiseCriticalError("1Canvas in NULL!!!!");
        }
        const canvas = this.canvas;
        const gameSettings = GameSettings.loadOrDefault();
        this.soundPlayer.setMusicEnabled(gameSettings.isMusicEnabled);
        this.soundPlayer.setSoundEnabled(gameSettings.isSoundEnabled);
        this.sceneController = new ThreeSceneController(canvas, false, gameSettings, false);
        this.terminal = new Terminal(this);
        this.navigationController = new NavigationController(this);
        this.minimapController = new MinimapController(this);
        this.uiController = new UIController(this);
        this.entitiesController = new EntitiesController(this);

        this.sceneController.preloadModels([
            "com.demensdeum.flame-steel-death-mask-2.filter",
            "com.demensdeum.flame-steel-death-mask-2.chest",
            "com.demensdeum.flame-steel-death-mask-2.seeker",
            "com.demensdeum.flame-steel-death-mask-2.teleport",
            "com.demensdeum.flame-steel-death-mask-2.grid"
        ]);





        debugPrint("Game Context Initialized...");
    }
    start(state) {
        this.state = state;
        this.isRunning = true;
        this.transitionTo(this.state);
    }
    raiseCriticalError(error) {
        if (this.debugEnabled) {
            console.error(error);
        }
        else {
            alert(error);
        }
        this.isRunning = false;
    }
    transitionTo(state) {
        debugPrint(`Transitioning to ${state.name}`);
        this.state = state;
        this.state.initialize();
    }
    step() {
        this.state.step();
        this.terminal.step();
        this.sceneController.step();
    }
}
