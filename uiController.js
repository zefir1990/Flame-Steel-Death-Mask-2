export class UIController {
    constructor(context) {
        this.context = context;
        this.terminalVisible = false;
        this.gameUIInitialized = false;
        this.init();
    }

    init() {
        console.log("UIController: initializing...");
        this.translateUI();

        const toggleButton = document.getElementById("terminal-toggle");
        if (toggleButton) {
            toggleButton.addEventListener("click", () => this.toggleTerminal());
        }

        const optionsButton = document.getElementById("options-toggle");
        if (optionsButton) {
            optionsButton.addEventListener("click", () => this.toggleOptions());
        }

        const optionsOkButton = document.getElementById("options-ok");
        if (optionsOkButton) {
            optionsOkButton.addEventListener("click", () => this.toggleOptions());
        }

        const musicSlider = document.getElementById("options-music-slider");
        const soundSlider = document.getElementById("options-sound-slider");

        if (musicSlider) {
            musicSlider.value = this.context.soundPlayer.musicVolume;
            musicSlider.addEventListener("input", (e) => {
                const volume = parseFloat(e.target.value);
                this.context.soundPlayer.setMusicVolume(volume);
                const settings = this.context.sceneController.gameSettings;
                settings.musicVolume = volume;
                settings.save();
            });
        }

        if (soundSlider) {
            soundSlider.value = this.context.soundPlayer.soundVolume;
            soundSlider.addEventListener("input", (e) => {
                const volume = parseFloat(e.target.value);
                this.context.soundPlayer.setSoundVolume(volume);
                const settings = this.context.sceneController.gameSettings;
                settings.soundVolume = volume;
                settings.save();
            });
        }

        if (this.context.terminal.isSingleplayerMode()) {
            this.showLoadingOverlay();
        } else {
            this.showRegistrationOverlay();
            this.checkAutoLogin();
        }

        const joinButton = document.getElementById("registration-join");
        const nameInput = document.getElementById("registration-name");
        console.log("UIController: joinButton:", joinButton, "nameInput:", nameInput);
        if (joinButton && nameInput) {
            joinButton.addEventListener("click", () => {
                const name = nameInput.value.trim();
                console.log("UIController: Join clicked, name:", name);
                if (name) {
                    localStorage.setItem("flame-steel-codename", name);
                    this.context.terminal.registerAndJoin(name);
                    this.context.soundPlayer.playLoop("com.demensdeum.flamesteeldeathmask2.dungeon.music.ogg", 0.2);
                } else {
                    alert(this.context.translator.translatedStringForKey("ENTER_CODENAME_ALERT"));
                }
            });

            nameInput.addEventListener("keydown", (event) => {
                if (event.key === "Enter") {
                    joinButton.click();
                }
            });
        }

        document.addEventListener("keydown", (event) => {
            if (event.key === "`" || event.key === "~" || event.key === "ё" || event.key === "Ё") {
                event.preventDefault();
                this.toggleTerminal();
            }
        });
    }

    translateUI() {
        const t = (key) => this.context.translator.translatedStringForKey(key);

        const elements = {
            "registration-title": "REGISTRATION_TITLE",
            "registration-subtitle": "REGISTRATION_SUBTITLE",
            "registration-join": "INITIALIZE_BUTTON",
            "registration-loading-title": "LOADING_TITLE",
            "registration-loading-subtitle": "LOADING_SUBTITLE",
            "terminal-toggle": "TOGGLE_CONSOLE",
            "label-layer": "ATTR_LAYER",
            "label-health": "ATTR_HEALTH",
            "label-attack": "ATTR_ATTACK",
            "label-defence": "ATTR_DEFENCE",
            "label-bits": "ATTR_BITS",
            "label-heals": "ATTR_HEALS",
            "nav-heal": "HEAL_BUTTON",
            "nav-attack": "ATTACK_BUTTON",
            "nav-unlock": "UNLOCK_BUTTON",
            "options-title": "OPTIONS_TITLE",
            "label-options-music": "OPTIONS_MUSIC",
            "label-options-sound": "OPTIONS_SOUND",
            "options-ok": "OPTIONS_OK"
        };

        for (const [id, key] of Object.entries(elements)) {
            const el = document.getElementById(id);
            if (el) {
                el.innerText = t(key);
            }
        }

        const nameInput = document.getElementById("registration-name");
        if (nameInput) {
            nameInput.placeholder = t("CODENAME_PLACEHOLDER");
        }
    }


    checkAutoLogin() {
        const storedName = localStorage.getItem("flame-steel-codename");
        if (storedName) {
            const nameInput = document.getElementById("registration-name");
            if (nameInput) {
                nameInput.value = storedName;
            }
            console.log("UIController: Auto-login with:", storedName);
            this.context.terminal.registerAndJoin(storedName);
            this.context.soundPlayer.playLoop("com.demensdeum.flamesteeldeathmask2.dungeon.music.ogg", 0.2);
        }
    }

    showRegistrationOverlay() {
        this.setRegistrationOverlayMode(true);
    }

    showLoadingOverlay() {
        this.setRegistrationOverlayMode(false);
    }

    setRegistrationOverlayMode(showForm) {
        const overlay = document.getElementById("registration-overlay");
        const form = document.getElementById("registration-form");
        const loading = document.getElementById("registration-loading");
        const nameInput = document.getElementById("registration-name");
        const joinButton = document.getElementById("registration-join");
        if (overlay) {
            overlay.style.display = "flex";
        }
        if (form) {
            form.style.display = showForm ? "flex" : "none";
        }
        if (loading) {
            loading.style.display = showForm ? "none" : "flex";
        }
        if (nameInput) {
            nameInput.disabled = !showForm;
        }
        if (joinButton) {
            joinButton.disabled = !showForm;
        }
    }

    hideRegistrationOverlay() {
        const overlay = document.getElementById("registration-overlay");
        if (overlay) {
            overlay.style.display = "none";
        }
    }

    toggleTerminal() {
        if (!this.gameUIInitialized) {
            return;
        }
        const terminal = document.getElementById("terminal");
        const minimap = document.getElementById("minimap-container");
        if (terminal) {
            this.terminalVisible = !this.terminalVisible;
            const display = this.terminalVisible ? "flex" : "none";
            terminal.style.display = display;
            if (minimap) {
                minimap.style.display = display;
            }
        }
    }

    toggleOptions() {
        if (!this.gameUIInitialized) {
            return;
        }
        const optionsOverlay = document.getElementById("options-overlay");
        if (optionsOverlay) {
            const isVisible = optionsOverlay.style.display === "flex";
            optionsOverlay.style.display = isVisible ? "none" : "flex";
        }
    }

    showMessage(text, duration = 4000) {
        // Translation check
        const translatedText = this.context.translator.translatedStringForKey(text);
        if (!translatedText.startsWith("No key:")) {
            text = translatedText;
        }

        const overlay = document.getElementById("game-message-overlay");
        const textEl = document.getElementById("game-message-text");
        if (overlay && textEl) {
            textEl.innerText = text;
            overlay.style.display = "flex";

            // Clear any existing timeout
            if (this._messageTimeout) clearTimeout(this._messageTimeout);

            if (duration > 0) {
                this._messageTimeout = setTimeout(() => {
                    overlay.style.display = "none";
                    this._messageTimeout = null;
                }, duration);
            }
        }
    }

    fadeOut(duration = 500) {
        console.log(`UIController: fadeOut starting, duration: ${duration}`);
        return new Promise((resolve) => {
            const overlay = document.getElementById("fade-overlay");
            if (!overlay) {
                console.warn("UIController: fade-overlay not found for fadeOut");
                resolve();
                return;
            }
            overlay.style.transition = `opacity ${duration}ms ease-in-out`;
            overlay.style.opacity = "1";
            setTimeout(() => {
                console.log("UIController: fadeOut complete");
                resolve();
            }, duration);
        });
    }

    fadeIn(duration = 500) {
        console.log(`UIController: fadeIn starting, duration: ${duration}`);
        return new Promise((resolve) => {
            const overlay = document.getElementById("fade-overlay");
            if (!overlay) {
                console.warn("UIController: fade-overlay not found for fadeIn");
                resolve();
                return;
            }
            overlay.style.transition = `opacity ${duration}ms ease-in-out`;
            overlay.style.opacity = "0";
            setTimeout(() => {
                console.log("UIController: fadeIn complete");
                resolve();
            }, duration);
        });
    }

    showGUI() {
        console.log("UIController: showGUI called");
        this.gameUIInitialized = true;
        const elements = [
            "minimap-container",
            "attributes-container",
            "navigation-controls",
            "action-controls",
            "terminal-toggle",
            "options-toggle"
        ];
        elements.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                if (id.includes("controls")) {
                    console.log(`UIController: showing flex element: ${id}`);
                    el.style.display = "flex";
                } else if (id === "minimap-container") {
                    console.log(`UIController: conditional show for : ${id}`);
                    el.style.display = this.terminalVisible ? "flex" : "none";
                } else {
                    console.log(`UIController: showing block element: ${id}`);
                    el.style.display = "block";
                }

            } else {
                console.warn(`UIController: showGUI: element not found: ${id}`);
            }
        });
    }

    showDamage(amount, color = "#ff0000") {
        const damageEl = document.createElement("div");
        damageEl.className = "damage-number";
        damageEl.innerText = `-${amount}`;
        damageEl.style.color = color;
        damageEl.style.textShadow = `0 0 10px #000, 0 0 20px ${color}`;

        // Random slight jitter in position
        const jitterX = (Math.random() - 0.5) * 100;
        const jitterY = (Math.random() - 0.5) * 50;
        damageEl.style.marginLeft = `${jitterX}px`;
        damageEl.style.marginTop = `${jitterY}px`;

        document.body.appendChild(damageEl);

        // Remove after animation finishes
        setTimeout(() => {
            damageEl.remove();
        }, 1500);
    }

    showGain(text, color = "#00ff00") {
        const gainEl = document.createElement("div");
        gainEl.className = "damage-number"; // Reuse styling/animation
        gainEl.innerText = text;
        gainEl.style.color = color;
        gainEl.style.textShadow = `0 0 10px #000, 0 0 20px ${color}`;

        // Random slight jitter in position to avoid overlap
        const jitterX = (Math.random() - 0.5) * 150;
        const jitterY = (Math.random() - 0.5) * 100 - 50; // Offset upwards slightly
        gainEl.style.marginLeft = `${jitterX}px`;
        gainEl.style.marginTop = `${jitterY}px`;

        document.body.appendChild(gainEl);

        // Remove after animation finishes
        setTimeout(() => {
            gainEl.remove();
        }, 1500);
    }

    showMiss(color = "#ffffff") {
        const missEl = document.createElement("div");
        missEl.className = "damage-number";
        missEl.innerText = this.context.translator.translatedStringForKey("MISS_LABEL");
        missEl.style.color = color;
        missEl.style.textShadow = `0 0 10px #000, 0 0 20px ${color}`;

        // Random slight jitter in position to avoid overlap
        const jitterX = (Math.random() - 0.5) * 100;
        const jitterY = (Math.random() - 0.5) * 50;
        missEl.style.marginLeft = `${jitterX}px`;
        missEl.style.marginTop = `${jitterY}px`;

        document.body.appendChild(missEl);

        // Remove after animation finishes
        setTimeout(() => {
            missEl.remove();
        }, 1500);
    }
}

