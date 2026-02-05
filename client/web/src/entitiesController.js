import * as THREE from "three";
import { Names } from "./names.js";
export class EntitiesController {
    constructor(context) {
        this.context = context;
        this.entities = new Map(); // publicUuid -> entityData
        this.awareness = new Map(); // publicUuid -> isAware
        this.floatOffsets = new Map(); // publicUuid -> floatOffset
        this.lastAwarenessSoundTime = 0;
        this.pollingInterval = null;
    }

    startPolling() {
        if (this.pollingInterval) return;

        this.pollingInterval = setInterval(() => {
            const terminal = this.context.terminal;
            if (terminal.lastTeleportMapId && terminal.lastTeleportPrivateUuid) {
                terminal.sendEntitiesRequest(terminal.lastTeleportMapId, terminal.lastTeleportPrivateUuid);
            }
        }, 5000);
    }

    stopPolling() {
        if (this.pollingInterval) {
            clearInterval(this.pollingInterval);
            this.pollingInterval = null;
        }
    }

    reconcile(serverEntities) {
        const localPublicUuid = this.context.terminal.publicUuid;
        const currentUuids = new Set(serverEntities.map(e => e.public_uuid));

        // 1. Remove entities no longer present
        for (const [uuid, entity] of this.entities.entries()) {
            if (!currentUuids.has(uuid)) {
                this.removeEntity(uuid);
            }
        }

        // 2. Add or update entities
        serverEntities.forEach(entity => {
            if (entity.public_uuid === localPublicUuid) return;

            const existing = this.entities.get(entity.public_uuid);
            if (!existing) {
                this.addEntity(entity);
            } else if (existing.x !== entity.x || existing.y !== entity.y) {
                this.updateEntity(entity);
            }
        });

        // 3. Update minimap
        if (this.context.minimapController) {
            this.context.minimapController.setEntities(Array.from(this.entities.values()));
        }
    }

    addEntity(entity) {
        const modelName = `com.demensdeum.flame-steel-death-mask-2.${entity.type}`;
        this.context.sceneController.addModelAt(
            entity.public_uuid,
            modelName,
            entity.x,
            1,
            entity.y,
            0,
            0,
            0,
            false,
            null,
            1.0,
            () => {
                if (entity.type === "filter") {
                    this.context.sceneController.objectPlayAnimation(entity.public_uuid, "floating");
                }

                // Fade-in animation for all entities
                const duration = 350; // 1 second
                const startTime = performance.now();
                const animateFade = (time) => {
                    const elapsed = time - startTime;
                    const progress = Math.min(elapsed / duration, 1);
                    this.context.sceneController.setObjectOpacity(entity.public_uuid, progress);
                    if (progress < 1) {
                        requestAnimationFrame(animateFade);
                    }
                };
                requestAnimationFrame(animateFade);
            },
            0xFFFFFF,
            true, // Always transparent for fade-in
            0.0   // Start with 0 opacity
        );
        this.entities.set(entity.public_uuid, entity);
        console.log(`Added entity ${entity.public_uuid} (${entity.type}) at (${entity.x}, ${entity.y}) with fade-in animation`);
    }


    updateEntity(entity) {
        const sceneController = this.context.sceneController;
        const startPos = sceneController.sceneObjectPosition(entity.public_uuid);
        const targetX = entity.x;
        const targetY = 1;
        const targetZ = entity.y;
        const duration = 500;
        const startTime = performance.now();

        const animate = (time) => {
            const elapsed = time - startTime;
            const progress = Math.min(elapsed / duration, 1);

            const currentX = startPos.x + (targetX - startPos.x) * progress;
            const currentZ = startPos.z + (targetZ - startPos.z) * progress;

            sceneController.moveObjectTo(
                entity.public_uuid,
                currentX,
                targetY,
                currentZ
            );

            if (progress < 1) {
                requestAnimationFrame(animate);
            }
        };
        requestAnimationFrame(animate);

        this.entities.set(entity.public_uuid, entity);
        console.log(`Smoothly updating entity ${entity.public_uuid} to (${entity.x}, ${entity.y})`);
    }

    removeEntity(uuid) {
        const duration = 350;
        const startTime = performance.now();
        const self = this;

        const animateFadeOut = (time) => {
            const elapsed = time - startTime;
            const progress = Math.min(elapsed / duration, 1);
            const opacity = 1.0 - progress;

            try {
                self.context.sceneController.setObjectOpacity(uuid, opacity);
            } catch (e) {
                console.warn(`EntitiesController: Failed to set opacity for ${uuid} during fade-out:`, e);
            }

            if (progress < 1) {
                requestAnimationFrame(animateFadeOut);
            } else {
                self.context.sceneController.removeObjectWithName(uuid);
                this.entities.delete(uuid);
                this.floatOffsets.delete(uuid);
                console.log(`Removed entity ${uuid} after fade-out animation`);
            }
        };
        requestAnimationFrame(animateFadeOut);
    }

    step() {
        const sceneController = this.context.sceneController;
        const cameraObject = sceneController.objects[Names.Camera];
        if (!cameraObject || !cameraObject.threeObject) return;

        const playerPos = cameraObject.threeObject.position;
        const scale = sceneController.scaleFactor;
        const range = 3 * scale; // 3 grid units
        const localPublicUuid = this.context.terminal.publicUuid;

        for (const [uuid, entity] of this.entities.entries()) {
            if (uuid === localPublicUuid) continue;

            const sceneObject = sceneController.objects[uuid];
            if (!sceneObject || !sceneObject.threeObject) continue;

            // Calculate direction from enemy to player
            const enemyPos = sceneObject.threeObject.position;
            const dx = playerPos.x - enemyPos.x;
            const dz = playerPos.z - enemyPos.z;
            const distSq = dx * dx + dz * dz;

            // Apply floating effect for filters
            if (entity.type === "filter") {
                if (!this.floatOffsets.has(uuid)) {
                    this.floatOffsets.set(uuid, Math.random() * Math.PI * 2);
                }
                const floatOffset = this.floatOffsets.get(uuid);
                const scale = sceneController.scaleFactor;
                const floatY = (1.0 + Math.sin(performance.now() * 0.002 + floatOffset) * 0.035) * scale;
                sceneObject.threeObject.position.y = floatY;
            }

            // Only rotate if within 3 cells
            if (distSq <= range * range) {
                // Calculate rotation angle to face the player
                const targetRotationY = Math.atan2(dx, dz);

                // Create quaternion from Y-axis rotation
                const targetQuaternion = new THREE.Quaternion();
                targetQuaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), targetRotationY);

                // Smoothly interpolate to target rotation using slerp
                const smoothingFactor = 0.1;
                sceneObject.threeObject.quaternion.slerp(targetQuaternion, smoothingFactor);

                if (entity.type === "filter") {
                    if (!this.awareness.has(uuid) || !this.awareness.get(uuid)) {
                        this.awareness.set(uuid, true);
                        const currentTime = Date.now();
                        const timeSinceLastSound = currentTime - this.lastAwarenessSoundTime;
                        if (timeSinceLastSound > 10000 && Math.random() < 0.3) {
                            console.log(`EntitiesController: Filter ${uuid} became aware! Playing sound.`);
                            this.context.soundPlayer.play("com.demensdeum.filter-aware.sound.ogg", 0.1);
                            this.lastAwarenessSoundTime = currentTime;
                        } else {
                            console.log(`EntitiesController: Filter ${uuid} became aware! (Cooldown active or rolled no-sound)`);
                        }
                    }
                }
            } else {
                if (entity.type === "filter") {
                    this.awareness.set(uuid, false);
                }
            }
        }
    }
}
