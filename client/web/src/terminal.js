import { Names } from "./names.js";
import { WebSocketsGameServer } from "./webSocketsGameServer.js";
import { SingleplayerGameServer } from "./singleplayerGameServer.js";

export class Terminal {
    constructor(context) {
        this.context = context;
        this.outputArea = document.getElementById("terminal-output");
        this.inputField = document.getElementById("terminal-input");
        this.history = JSON.parse(localStorage.getItem("terminal-history") || "[]");
        this.historyIndex = -1;
        this.currentInput = "";

        this.lastTeleportMapId = localStorage.getItem("terminal-last-map-id") || null;
        this.lastTeleportPrivateUuid = null;
        this.lastAttributes = null;
        this.lastTeleportX = undefined;
        this.lastTeleportY = undefined;
        this.publicUuid = null;
        this.entityType = null;

        if (!this.outputArea || !this.inputField) {
            console.error("Terminal elements not found!");
            return;
        }

        this.inputField.addEventListener("keydown", (event) => {
            if (event.key === "Enter") {
                const command = this.inputField.value;
                this.handleCommand(command);
                if (command.trim() !== "") {
                    this.history.push(command);
                    localStorage.setItem("terminal-history", JSON.stringify(this.history));
                }
                this.historyIndex = -1;
                this.inputField.value = "";

            } else if (event.key === "ArrowUp") {
                event.preventDefault();
                if (this.history.length > 0) {
                    if (this.historyIndex === -1) {
                        this.currentInput = this.inputField.value;
                        this.historyIndex = this.history.length - 1;
                    } else if (this.historyIndex > 0) {
                        this.historyIndex--;
                    }
                    this.inputField.value = this.history[this.historyIndex];
                }
            } else if (event.key === "ArrowDown") {
                event.preventDefault();
                if (this.historyIndex !== -1) {
                    if (this.historyIndex < this.history.length - 1) {
                        this.historyIndex++;
                        this.inputField.value = this.history[this.historyIndex];
                    } else {
                        this.historyIndex = -1;
                        this.inputField.value = this.currentInput;
                    }
                }
            }
        });


        this.attributesPollInterval = null;
        this.privateUuidForAttributes = null;
        this.mapReconstructionTimeout = null;
        this.startTime = performance.now() * 0.001;
        this.environmentModelName = null;
        this.hasConnectedOnce = false;

        this.server = Terminal.createGameServer();
        this.welcomeMessageShown = false;
        this.setupServerHandlers();
        this.server.connect();
    }

    static createGameServer() {
        const urlParams = new URLSearchParams(window.location.search);
        const isSingleplayer = urlParams.get('singleplayer') === 'true';

        if (isSingleplayer) {
            console.log("Terminal: Initializing SingleplayerGameServer");
            return new SingleplayerGameServer();
        } else {
            console.log("Terminal: Initializing WebSocketsGameServer");
            return new WebSocketsGameServer();
        }
    }

    isSingleplayerMode() {
        return this.server.serverName() === "Singleplayer";
    }

    setupServerHandlers() {
        this.server.onOpen((url) => {
            this.hasConnectedOnce = true;
            this.println(`--- Connected to ${this.server.serverName()} server (${url}) ---`);
            this.println(this.context.translator.translatedStringForKey("WELCOME_BACK_MESSAGE"));
            this.println(this.context.translator.translatedStringForKey("TOGGLE_CONSOLE") + ": Type 'help' for a list of commands.");
            if (this.isSingleplayerMode() && !this.publicUuid && !this._joining) {
                this.registerAndJoin(Terminal.defaultSingleplayerName);
            }
        });

        this.server.onMessage((data, raw) => {
            if (data) {
                this.handleServerResponse(data);
            } else {
                this.println("Server (Raw): " + raw);
            }
        });

        this.server.onClose(() => {
            if (!this.hasConnectedOnce && this.server.serverName() === "Multiplayer") {
                this.switchToSingleplayer();
            } else {
                this.println("--- Connection lost. Reconnecting in 5s... ---");
                setTimeout(() => this.server.connect(), 5000);
            }
        });

        this.server.onError((error) => {
            if (!this.hasConnectedOnce && this.server.serverName() === "Multiplayer") {
                this.switchToSingleplayer();
            } else {
                this.println("--- Connection error. Retrying in 5s... ---");
            }
        });
    }

    switchToSingleplayer() {
        this.println("--- Multiplayer server unreachable. Switching to Singleplayer mode... ---");
        this.server = new SingleplayerGameServer();
        this.setupServerHandlers();
        if (this.context.uiController) {
            this.context.uiController.showLoadingOverlay();
        }
        this.server.connect();
    }

    registerAndJoin(name) {
        console.log("Terminal: registerAndJoin called with:", name);
        console.log("Terminal: server connected:", this.server.isConnected);
        if (!this.server.isConnected) {
            this.println(this.context.translator.translatedStringForKey("ERROR_NOT_CONNECTED"));
            console.error("Terminal: Cannot register, server not connected.");
            return;
        }
        this.println(this.context.translator.translatedStringForKey("INITIALIZING_IDENTITY") + name);
        this.server.register(name, "seeker");
        this._lastRegisterPrivateUuid = name;
        this._lastRegisterEntityType = "seeker";
        this._joining = true;
    }

    startAttributesPolling(privateUuid) {
        this.privateUuidForAttributes = privateUuid;

        // Stop any existing polling
        if (this.attributesPollInterval) {
            clearInterval(this.attributesPollInterval);
        }

        // Start polling every 4 seconds
        this.attributesPollInterval = setInterval(() => {
            if (this.server.isConnected && this.privateUuidForAttributes) {
                this.server.requestAttributes(this.privateUuidForAttributes);
            }
        }, 4000);

        // Do an immediate poll
        if (this.server.isConnected) {
            this.server.requestAttributes(this.privateUuidForAttributes);
        }
    }

    stopAttributesPolling() {
        if (this.attributesPollInterval) {
            clearInterval(this.attributesPollInterval);
            this.attributesPollInterval = null;
        }
        this.privateUuidForAttributes = null;
    }

    saveMapId(id) {
        if (id) {
            this.lastTeleportMapId = id;
            localStorage.setItem("terminal-last-map-id", id);
        }
    }

    updateAttributesDisplay(attributes) {
        const healthSpan = document.getElementById('attr-health');
        const attackSpan = document.getElementById('attr-attack');
        const defenceSpan = document.getElementById('attr-defence');
        const bitsSpan = document.getElementById('attr-bits');
        const healsSpan = document.getElementById('attr-heals');

        if (healthSpan) healthSpan.textContent = `${attributes.current_health}/${attributes.max_health}`;
        if (attackSpan) attackSpan.textContent = attributes.attack;
        if (defenceSpan) defenceSpan.textContent = attributes.defence;
        if (bitsSpan) bitsSpan.textContent = attributes.bits;
        if (healsSpan) healsSpan.textContent = attributes.heal_items || 0;
    }


    handleCommand(user_input) {
        user_input = user_input.trim();
        if (!user_input) return;

        this.println(`>>> ${user_input}`);

        const parts = user_input.split(/\s+/);
        const cmd = parts[0].toLowerCase();


        if (cmd === "help") {
            this.println(this.context.translator.translatedStringForKey("HELP_COMMANDS"));
            return;
        }

        if (cmd === "clear") {
            this.clear();
            return;
        }

        if (cmd === "exit" || cmd === "quit") {
            this.println("Goodbye!");
            // Optional: close tab or just stop
            return;
        }

        if (!this.server.isConnected) {
            this.println("Error: Not connected to server.");
            return;
        }

        if (cmd === "health") {
            this.server.send({ type: "health" });
        } else if (cmd === "register") {
            if (parts.length < 3) {
                this.println("Error: Missing arguments. Usage: register <private_uuid> <type>");
                return;
            }
            const privateUuid = parts[1];
            const entityType = parts[2].toLowerCase();
            const validTypes = ["seeker", "filter", "chest", "teleport"];

            if (!validTypes.includes(entityType)) {
                this.println(`Error: Invalid entity_type '${entityType}'. Allowed types: ${validTypes.join(", ")}`);
                return;
            }

            this.server.register(privateUuid, entityType);
            // Store for later use in registration response
            this._lastRegisterPrivateUuid = privateUuid;
            this._lastRegisterEntityType = entityType;
        } else if (cmd === "map") {
            if (parts.length < 3) {
                this.println("Error: Missing arguments. Usage: map <map_id> <private_uuid>");
                return;
            }
            this.saveMapId(parts[1]);
            this.lastTeleportPrivateUuid = parts[2];
            this.server.requestMap(this.lastTeleportMapId, this.lastTeleportPrivateUuid);
        } else if (cmd === "teleport") {
            if (parts.length < 5) {
                this.println("Error: Missing arguments. Usage: teleport <map_id> <x> <y> <private_uuid>");
                return;
            }
            this.saveMapId(parts[1]);
            this.lastTeleportX = parseInt(parts[2]);
            this.lastTeleportY = parseInt(parts[3]);
            this.lastTeleportPrivateUuid = parts[4];
            this.server.teleport(this.lastTeleportMapId, this.lastTeleportX, this.lastTeleportY, this.lastTeleportPrivateUuid);
        } else if (cmd === "entities") {
            if (parts.length < 3) {
                this.println("Error: Missing arguments. Usage: entities <map_id> <private_uuid>");
                return;
            }
            this.server.requestEntities(parts[1], parts[2]);
        } else if (cmd === "attributes") {
            if (parts.length < 2) {
                this.println("Error: Missing private_uuid. Usage: attributes <private_uuid>");
                return;
            }
            this.server.requestAttributes(parts[1]);
        } else if (cmd === "heal") {
            if (parts.length < 2) {
                this.println("Error: Missing private_uuid. Usage: heal <private_uuid>");
                return;
            }
            this.server.heal(parts[1]);
        } else if (cmd === "attack") {
            if (parts.length < 3) {
                this.println("Error: Missing arguments. Usage: attack <target_public_uuid> <attacker_private_uuid>");
                return;
            }
            this.server.attack(parts[1], parts[2]);
        } else if (cmd === "unlock") {
            if (parts.length < 3) {
                this.println("Error: Missing arguments. Usage: unlock <target_public_uuid> <unlocker_private_uuid>");
                return;
            }
            this.server.unlock(parts[1], parts[2]);
        } else {
            this.println(`Unknown command: '${cmd}'. Type 'help' for available commands.`);
        }
    }

    sendTeleport(mapId, x, y, uuid) {
        if (!this.server.isConnected) {
            this.println("Error: Cannot teleport, server disconnected.");
            return;
        }
        this.println(`>>> GUI Teleport to ${x}, ${y}`);
        this.lastTeleportX = x;
        this.lastTeleportY = y;
        this.server.teleport(mapId, x, y, uuid);
    }

    sendAttack(targetPublicUuid) {
        if (!this.server.isConnected) {
            this.println("Error: Cannot attack, server disconnected.");
            return;
        }
        if (!this.lastTeleportPrivateUuid) {
            this.println("Error: No private UUID found. Register first.");
            return;
        }
        this.println(`>>> GUI Attack on ${targetPublicUuid}`);
        this.server.attack(targetPublicUuid, this.lastTeleportPrivateUuid);
    }

    sendUnlock(targetPublicUuid) {
        if (!this.server.isConnected) {
            this.println("Error: Cannot unlock, server disconnected.");
            return;
        }
        if (!this.lastTeleportPrivateUuid) {
            this.println("Error: No private UUID found. Register first.");
            return;
        }
        this.println(`>>> GUI Unlock on ${targetPublicUuid}`);
        this.server.unlock(targetPublicUuid, this.lastTeleportPrivateUuid);
    }

    sendHeal() {
        if (!this.server.isConnected) {
            this.println("Error: Cannot heal, server disconnected.");
            return;
        }
        if (!this.lastTeleportPrivateUuid) {
            this.println("Error: No private UUID found. Register first.");
            return;
        }
        this.println(`>>> GUI Heal`);
        this.server.heal(this.lastTeleportPrivateUuid);
    }

    sendEntitiesRequest(mapId, privateUuid) {
        if (!this.server.isConnected) {
            return;
        }
        this.server.requestEntities(mapId, privateUuid);
    }

    syncPlayerPosition() {
        if (!this.lastTeleportMapId || !this.lastTeleportPrivateUuid) {
            return;
        }

        const sceneController = this.context.sceneController;
        const position = sceneController.sceneObjectPosition(Names.Camera);
        const scale = sceneController.scale;

        const x = Math.round(position.x);
        const y = Math.round(position.z);

        this.lastTeleportX = x;
        this.lastTeleportY = y;

        this.sendTeleport(this.lastTeleportMapId, x, y, this.lastTeleportPrivateUuid);
    }


    handleServerResponse(data) {

        if (data.type === "map") {
            this.println("\n--- Map Received ---");
            const grid = data.data.grid;
            grid.forEach(row => {
                this.println(row);
            });
            this.println("--- End of Map ---\n");

            const layerSpan = document.getElementById('attr-layer');
            if (layerSpan) {
                layerSpan.textContent = data.data.id;
            }

            // Debounce the heavy reconstruction logic
            if (this.mapReconstructionTimeout) {
                clearTimeout(this.mapReconstructionTimeout);
            }

            this.mapReconstructionTimeout = setTimeout(async () => {
                await this.context.uiController.fadeOut(500);

                try {
                    if (!this.welcomeMessageShown) {
                        this.welcomeMessageShown = true;
                        setTimeout(() => {
                            if (this.context.uiController) {
                                const welcome = this.context.translator.translatedStringForKey("WELCOME_BACK_MESSAGE");
                                const serverType = this.server.serverName();
                                this.context.uiController.showMessage(`${welcome}\n\n${serverType}`, 3000);
                            }
                        }, 1000);
                    }

                    this.println("Constructing 3D Scene...");
                    this.context.minimapController.setGrid(grid);
                    this.context.sceneController.removeAllSceneObjectsExceptCamera();
                    this.context.sceneController.addEnvironmentLight(0xffffff, 4.0);
                    this.context.sceneController.setFog(0xFFFFFF, 1, 40);

                    const modelName = "com.demensdeum.flame-steel-death-mask-2.grid";
                    this.environmentModelName = modelName;
                    const environmentPositions = [];

                    for (let y = 0; y < grid.length; y++) {
                        const row = grid[y];
                        for (let x = 0; x < row.length; x++) {
                            const char = row[x];
                            if (char === 'X') {
                                // Only add wall if neighbor is ground
                                let hasGroundNeighbor = false;
                                for (let dy = -1; dy <= 1; dy++) {
                                    for (let dx = -1; dx <= 1; dx++) {
                                        if (dx === 0 && dy === 0) continue;
                                        const ny = y + dy;
                                        const nx = x + dx;
                                        if (ny >= 0 && ny < grid.length && nx >= 0 && nx < row.length) {
                                            if (grid[ny][nx] === '_') {
                                                hasGroundNeighbor = true;
                                                break;
                                            }
                                        }
                                    }
                                    if (hasGroundNeighbor) break;
                                }

                                if (hasGroundNeighbor) {
                                    environmentPositions.push({ x, y: 1, z: y });
                                }
                            } else if (char === '_') {
                                environmentPositions.push({ x, y: 0, z: y });
                                if (Math.random() > 0.2) {
                                    environmentPositions.push({ x, y: 2, z: y });
                                }
                            }
                        }
                    }
                    this.context.sceneController.addInstancedModel(modelName, modelName, environmentPositions);

                    const cameraLightName = "PlayerCameraLight";
                    this.context.sceneController.addPointLight(cameraLightName, { x: 0, y: 0, z: 0 }, 0xd3d3d3, 1.0, 5, 2);
                    this.context.sceneController.stickObjectToObject(cameraLightName, "Camera");

                    this.println("3D Scene Construction Complete.");

                    // Top-down camera view
                    const mazeHeight = grid.length;
                    const mazeWidth = grid[0].length;
                    const centerX = mazeWidth / 2;
                    const centerZ = mazeHeight / 2;
                    const viewDistance = Math.max(mazeWidth, mazeHeight) * 1.2;

                    this.context.sceneController.moveObjectTo(Names.Camera, centerX, viewDistance, centerZ);
                    const s = this.context.sceneController.scaleFactor;
                    this.context.sceneController.orbitControls.target.set(centerX * s, 0, centerZ * s);
                    this.context.sceneController.orbitControls.update();
                    this.println("Camera set to top-down view.");

                    // Auto-teleport to food/ground if possible
                    const groundCells = [];
                    for (let y = 0; y < grid.length; y++) {
                        for (let x = 0; x < grid[y].length; x++) {
                            if (grid[y][x] === '_') {
                                groundCells.push({ x, y });
                            }
                        }
                    }

                    if (groundCells.length > 0) {
                        const randomCell = groundCells[Math.floor(Math.random() * groundCells.length)];
                        this.println(`Auto-teleporting to random free space: (${randomCell.x}, ${randomCell.y})`);

                        // Explicitly update cache variables to ensure consistency
                        const mapId = data.data.id;
                        const privateUuid = this.lastTeleportPrivateUuid;

                        this.saveMapId(mapId);
                        this.lastTeleportX = randomCell.x;
                        this.lastTeleportY = randomCell.y;

                        this.sendTeleport(mapId, randomCell.x, randomCell.y, privateUuid);

                        // Explicitly set camera position for the initial spawn since teleport visuals are ignored
                        const x = randomCell.x;
                        const z = randomCell.y;
                        const height = 1;

                        this.context.sceneController.moveObjectTo(Names.Camera, x, height, z);

                        // Scan for the longest free space direction
                        const directions = [
                            { angle: 0, dx: 1, dy: 0 },   // Right
                            { angle: 90, dx: 0, dy: 1 },  // Down
                            { angle: 180, dx: -1, dy: 0 }, // Left
                            { angle: 270, dx: 0, dy: -1 } // Up
                        ];

                        let bestAngle = 0;
                        let maxFreeSpace = -1;

                        directions.forEach(dir => {
                            let freeSpace = 0;
                            let checkX = x + dir.dx;
                            let checkY = z + dir.dy;

                            while (
                                checkY >= 0 && checkY < grid.length &&
                                checkX >= 0 && checkX < grid[checkY].length &&
                                grid[checkY][checkX] === '_'
                            ) {
                                freeSpace++;
                                checkX += dir.dx;
                                checkY += dir.dy;
                            }

                            if (freeSpace > maxFreeSpace) {
                                maxFreeSpace = freeSpace;
                                bestAngle = dir.angle;
                            }
                        });

                        this.context.navigationController.facingAngle = bestAngle;

                        // Orient camera based on the scanned best angle
                        const rad = (bestAngle * Math.PI) / 180;
                        const lookDistance = 1;
                        const targetX = x + Math.cos(rad) * lookDistance;
                        const targetZ = z + Math.sin(rad) * lookDistance;

                        const s = this.context.sceneController.scaleFactor;
                        this.context.sceneController.orbitControls.target.set(targetX * s, height * s, targetZ * s);
                        this.context.sceneController.orbitControls.update();
                        this.context.minimapController.update();
                        this.context.navigationController.updateCameraRotation();
                    }
                } catch (e) {
                    console.error("Terminal: error during map reconstruction:", e);
                    this.println("Error: Failed to reconstruct map scene.");
                } finally {
                    if (this.context.uiController) {
                        this.context.uiController.hideRegistrationOverlay();
                        this.context.uiController.showGUI();
                    }
                    await this.context.uiController.fadeIn(500);
                }
            }, 1000); // 1 second debounce

        } else if (data.type === "register") {
            this.println(`Registration successful! Your public_uuid is: ${data.public_uuid}`);
            this.publicUuid = data.public_uuid;
            this.entityType = this._lastRegisterEntityType;

            // Auto-start attributes polling if we have a private_uuid

            if (this._lastRegisterPrivateUuid) {
                this.println("Starting attributes polling...");
                this.startAttributesPolling(this._lastRegisterPrivateUuid);
            }

            if (this._joining) {
                const joinMapId = this.lastTeleportMapId || "1";
                this.println(`Joining world map ${joinMapId}...`);
                this.server.requestMap(joinMapId, this._lastRegisterPrivateUuid);
                this.saveMapId(joinMapId);
                this.lastTeleportPrivateUuid = this._lastRegisterPrivateUuid;
                this._joining = false;

                if (this.context.uiController && !this.isSingleplayerMode()) {
                    this.context.uiController.hideRegistrationOverlay();
                }
            }
        } else if (data.type === "attributes") {
            // Update the attributes display silently (don't print to terminal)
            if (data.attributes) {
                this.updateAttributesDisplay(data.attributes);

                const attrs = data.attributes;
                if (!this.lastAttributes) {
                    this.lastAttributes = { ...attrs };
                } else {
                    const gains = [];
                    if (attrs.current_health > this.lastAttributes.current_health) {
                        gains.push(`+${attrs.current_health - this.lastAttributes.current_health} Health`);
                    }
                    if (attrs.max_health > this.lastAttributes.max_health) {
                        gains.push(`+${attrs.max_health - this.lastAttributes.max_health} Max Health`);
                    }
                    if (attrs.attack > this.lastAttributes.attack) {
                        gains.push(`+${attrs.attack - this.lastAttributes.attack} Attack`);
                    }
                    if (attrs.defence > this.lastAttributes.defence) {
                        gains.push(`+${attrs.defence - this.lastAttributes.defence} Defence`);
                    }
                    if (attrs.bits > this.lastAttributes.bits) {
                        gains.push(`+${attrs.bits - this.lastAttributes.bits} Bits`);
                    }
                    if (attrs.heal_items > this.lastAttributes.heal_items) {
                        gains.push(`+${attrs.heal_items - this.lastAttributes.heal_items} Heal Items`);
                    }

                    if (this.context.uiController) {
                        gains.forEach((gain, index) => {
                            // Slight delay between each gain animation to make them distinct
                            setTimeout(() => {
                                this.context.uiController.showGain(gain);
                            }, index * 200);
                        });

                        // Still handle damage animation separately
                        if (attrs.current_health < this.lastAttributes.current_health) {
                            const damage = this.lastAttributes.current_health - attrs.current_health;
                            this.context.uiController.showDamage(damage);
                        }
                    }

                    this.lastAttributes = { ...attrs };
                }

                if (data.attributes.current_health <= 0) {
                    this.println("Health critical! Emergency teleport to Respawn Hub...");
                    const uuid = this.privateUuidForAttributes || this._lastRegisterPrivateUuid;
                    if (uuid) {
                        this.handleCommand(`map 1 ${uuid}`);
                    }
                }
            }
        } else if (data.type === "heal") {
            if (data.status === "OK") {
                this.println(`Healed for ${data.heal_amount} HP!`);
                this.println(`Health: ${data.old_health} -> ${data.new_health}`);
            } else {
                this.println(`Heal failed.`);
            }
        } else if (data.type === "attack") {
            if (data.status === "OK") {
                this.println(`Attack successful!`);
                this.println(`Damage dealt: ${data.damage}`);
                this.println(`Target health: ${data.target_remaining_health}`);

                if (this.context.uiController) {
                    this.context.uiController.showDamage(data.damage, "#ffff00");
                }

                if (data.entity_removed) {
                    this.println(`Target destroyed!`);
                }
            } else if (data.status === "MISS") {
                this.println(`Attack MISSED: ${data.error}`);
                if (this.context.uiController) {
                    this.context.uiController.showMiss();
                }
            } else {
                this.println(`Attack failed: ${data.error || "Unknown error"}`);
            }
        } else if (data.type === "unlock") {
            if (data.status === "OK") {
                this.println(`Unlock successful!`);
                this.context.soundPlayer.play("com.demensdeum.flamesteeldeathmask2.pickup.sound.ogg");
                if (data.loot) {
                    this.println(`Loot received:`);
                    if (data.loot.bits) this.println(`- Bits: ${data.loot.bits}`);
                    if (data.loot.attack) this.println(`- Attack: ${data.loot.attack}`);
                    if (data.loot.defence) this.println(`- Defence: ${data.loot.defence}`);
                    if (data.loot.max_health) this.println(`- Max Health: ${data.loot.max_health}`);
                    if (data.loot.heal_items) this.println(`- Heal Items: ${data.loot.heal_items}`);
                }
            } else {
                this.println(`Unlock failed: ${data.error || "Unknown error"}`);
            }
        } else if (data.type === "teleport") {
            this.println(`Teleport successful! Public UUID: ${data.public_uuid}`);
            if (data.public_uuid) {
                this.publicUuid = data.public_uuid;
            }

            // IGNORE SERVER VISUAL UPDATES - CLIENT AUTHORITATIVE
            // We only keep the secondary triggers (polling, map transitions)
            if (this.context.entitiesController) {
                this.context.entitiesController.startPolling();

                if (this.lastTeleportX !== undefined && this.lastTeleportY !== undefined) {
                    const x = this.lastTeleportX;
                    const z = this.lastTeleportY;

                    // Check if player is on a teleport entity
                    for (const entity of this.context.entitiesController.entities.values()) {
                        if (entity.type === 'teleport' && entity.x === x && entity.y === z) {
                            const nextMapId = parseInt(this.lastTeleportMapId) + 1;
                            this.println(`Character is on top of teleport: transitioning to map ${nextMapId}`);
                            this.handleCommand(`map ${nextMapId} ${this.lastTeleportPrivateUuid}`);
                            break;
                        }
                    }
                }
            }



        } else if (data.type === "entities") {
            this.println(`\n--- Entities on Map ${data.map_id} ---`);
            if (data.entities && data.entities.length > 0) {
                data.entities.forEach(entity => {
                    this.println(`- [${entity.type.toUpperCase()}] UUID: ${entity.public_uuid} at (${entity.x}, ${entity.y})`);
                });
            } else {
                this.println("No entities found.");
            }
            this.println("--- End of Entities ---\n");

            if (this.context.entitiesController) {
                this.context.entitiesController.reconcile(data.entities);
            }

            // Sync check: Ensure player position is consistent
            if (this.publicUuid && data.entities) {
                const playerEntity = data.entities.find(e => e.public_uuid === this.publicUuid);
                if (playerEntity) {
                    if (playerEntity.x !== this.lastTeleportX || playerEntity.y !== this.lastTeleportY) {
                        console.warn(`Sync mismatch! Client: (${this.lastTeleportX}, ${this.lastTeleportY}), Server: (${playerEntity.x}, ${playerEntity.y})`);
                        // Auto-correct server
                        this.syncPlayerPosition();
                    }
                }
            }
        } else if (data.status === "OK") {


            this.println("Server status: OK");
        } else if (data.error) {
            this.println(`Server error: ${data.error}`);
        } else {
            this.println("Response from server:");
            this.println(JSON.stringify(data, null, 2));
        }
    }


    println(text) {
        const line = document.createElement("div");
        line.style.marginBottom = "4px";
        line.textContent = text;
        line.style.whiteSpace = "pre-wrap";
        this.outputArea.appendChild(line);

        while (this.outputArea.children.length > 1000) {
            this.outputArea.removeChild(this.outputArea.firstChild);
        }

        this.outputArea.scrollTop = this.outputArea.scrollHeight;
    }

    clear() {
        this.outputArea.innerHTML = "";
    }

    step() {
        const sceneController = this.context.sceneController;
        if (!sceneController.instancedMeshes) return;

        const time = (performance.now() * 0.001) - this.startTime; // Relative time
        const frequency = 1.125; // 3x faster than original 0.375

        // Pulsing sine wave for neon effect, starting from 0 (original texture)
        // Peaks at 0.2 (20% intensity)
        const intensity = (1.0 - Math.cos(time * frequency)) * 0.1;

        if (this.environmentModelName && this.environmentModelName in sceneController.instancedMeshes) {
            sceneController.setLightIntensity(this.environmentModelName, intensity);
        }
    }
}
Terminal.defaultSingleplayerName = "DeDeR";
