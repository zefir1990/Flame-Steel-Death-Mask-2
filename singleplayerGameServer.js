import { GameServer } from "./gameServer.js";

export class SingleplayerGameServer extends GameServer {
    constructor() {
        super();
        this.users = new Map(); // private_uuid -> userDoc
        this.maps = new Map();  // map_id -> mapDoc
        this.positions = new Map(); // private_uuid -> posDoc
        this.mapEntities = new Map(); // map_id -> Set(private_uuid)

        this.messageCallback = null;
        this.openCallback = null;
        this.closeCallback = null;
        this.errorCallback = null;

        this.aiLoopDelay = 2000;
        this.movementLoopDelay = 500;
        this.spawnerMinDelay = 5000;
        this.spawnerMaxDelay = 20000;

        this._isConnected = false;
        this.STORAGE_KEY = "singleplayer-game-data";
        this.loadPersistentData();
    }

    loadPersistentData() {
        try {
            const dataRaw = localStorage.getItem(this.STORAGE_KEY);
            if (dataRaw) {
                const data = JSON.parse(dataRaw);
                if (data.users) {
                    // Convert plain object back to Map
                    this.users = new Map(Object.entries(data.users));
                    console.log("SingleplayerGameServer: Loaded persistent user data.");
                }
            }
        } catch (e) {
            console.error("SingleplayerGameServer: Failed to load persistent data:", e);
        }
    }

    savePersistentData() {
        try {
            const data = {
                users: Object.fromEntries(this.users)
            };
            localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
            console.error("SingleplayerGameServer: Failed to save persistent data:", e);
        }
    }

    serverName() {
        return "Singleplayer";
    }

    connect() {
        setTimeout(() => {
            this._isConnected = true;
            if (this.openCallback) this.openCallback("local://singleplayer");
            this.startLoops();
        }, 100);
    }

    send(message) {
        if (!this._isConnected) return;

        // Simulate async processing
        setTimeout(() => {
            this.handleIncomingMessage(message);
        }, 10);
    }

    handleIncomingMessage(message) {
        let response = null;

        try {
            if (message.type === 'health') {
                response = { status: 'OK' };
            } else if (message.type === 'register') {
                response = this.handleRegister(message);
            } else if (message.type === 'map') {
                response = this.handleMap(message);
            } else if (message.type === 'teleport') {
                response = this.handleTeleport(message);
            } else if (message.type === 'entities') {
                response = this.handleEntities(message);
            } else if (message.type === 'attributes') {
                response = this.handleAttributes(message);
            } else if (message.type === 'heal') {
                response = this.handleHeal(message);
            } else if (message.type === 'attack') {
                response = this.handleAttack(message);
            } else if (message.type === 'unlock') {
                response = this.handleUnlock(message);
            }

            if (response && this.messageCallback) {
                // Ensure response has type if not set
                if (!response.type) response.type = message.type;
                this.messageCallback(response, JSON.stringify(response));
            }
        } catch (e) {
            console.error("SingleplayerGameServer Error:", e);
        }
    }

    // --- Handlers ---

    handleRegister(message) {
        const { private_uuid, entity_type } = message;
        let user = this.users.get(private_uuid);

        if (!user) {
            const publicUuid = self.crypto.randomUUID();
            user = {
                private_uuid,
                public_uuid: publicUuid,
                type: entity_type || 'seeker',
                attributes: {
                    bits: 0,
                    attack: 1,
                    defence: 1,
                    current_health: 10,
                    max_health: 10,
                    heal_items: 0
                }
            };
            this.users.set(private_uuid, user);
            this.savePersistentData();
        } else if (entity_type && entity_type !== user.type) {
            user.type = entity_type;
            this.savePersistentData();
        }

        return { type: 'register', public_uuid: user.public_uuid, entity_type: user.type };
    }

    handleMap(message) {
        const { id, private_uuid } = message;
        const user = this.users.get(private_uuid);
        if (!user) return { error: 'Unauthorized' };

        let map = this.maps.get(id);
        if (!map) {
            map = this.generateMap(id);
            this.maps.set(id, map);
        }

        if (id === "1") {
            user.attributes.current_health = user.attributes.max_health;
        }

        this.spawnTeleportIfNeeded(id, map.grid);

        return { type: 'map', data: map };
    }

    handleTeleport(message) {
        const { map_id, x, y, private_uuid } = message;
        const user = this.users.get(private_uuid);
        if (!user) return { error: 'Unauthorized' };

        const oldPos = this.positions.get(private_uuid);
        if (oldPos && oldPos.map_id !== map_id) {
            const oldSet = this.mapEntities.get(oldPos.map_id);
            if (oldSet) oldSet.delete(private_uuid);
        }

        let newSet = this.mapEntities.get(map_id);
        if (!newSet) {
            newSet = new Set();
            this.mapEntities.set(map_id, newSet);
        }
        newSet.add(private_uuid);

        this.positions.set(private_uuid, {
            private_uuid,
            public_uuid: user.public_uuid,
            x,
            y,
            map_id,
            type: user.type
        });

        return { type: 'teleport', status: 'OK', public_uuid: user.public_uuid };
    }

    handleEntities(message) {
        const { map_id, private_uuid } = message;
        if (!this.users.has(private_uuid)) return { error: 'Unauthorized' };

        const entityUuids = this.mapEntities.get(map_id) || new Set();
        const entities = [];

        for (const uuid of entityUuids) {
            const pos = this.positions.get(uuid);
            if (pos && pos.map_id === map_id) {
                entities.push({
                    public_uuid: pos.public_uuid,
                    x: pos.x,
                    y: pos.y,
                    map_id: pos.map_id,
                    type: pos.type
                });
            }
        }

        return { type: 'entities', map_id, entities };
    }

    handleAttributes(message) {
        const { private_uuid } = message;
        const user = this.users.get(private_uuid);
        if (!user) return { error: 'Unauthorized' };

        return {
            type: 'attributes',
            public_uuid: user.public_uuid,
            attributes: user.attributes
        };
    }

    handleHeal(message) {
        const { private_uuid } = message;
        const user = this.users.get(private_uuid);
        if (!user || user.attributes.heal_items <= 0) return { status: 'FAIL' };

        const healAmount = 5;
        const oldHealth = user.attributes.current_health;
        user.attributes.current_health = Math.min(user.attributes.max_health, user.attributes.current_health + healAmount);
        user.attributes.heal_items--;

        this.savePersistentData();

        return {
            type: 'heal',
            status: 'OK',
            heal_amount: healAmount,
            old_health: oldHealth,
            new_health: user.attributes.current_health
        };
    }

    handleAttack(message) {
        const { target_public_uuid, attacker_private_uuid } = message;
        const attacker = this.users.get(attacker_private_uuid);
        if (!attacker) return { status: 'FAIL', error: 'Unauthorized' };

        // Find target
        let targetPrivateUuid = null;
        for (const [uuid, user] of this.users.entries()) {
            if (user.public_uuid === target_public_uuid) {
                targetPrivateUuid = uuid;
                break;
            }
        }

        if (!targetPrivateUuid) return { status: 'MISS', error: 'Target not found' };

        const target = this.users.get(targetPrivateUuid);
        const attackerPos = this.positions.get(attacker_private_uuid);
        const targetPos = this.positions.get(targetPrivateUuid);

        if (!attackerPos || !targetPos || attackerPos.map_id !== targetPos.map_id) {
            return { status: 'MISS', error: 'Out of range' };
        }

        const dist = Math.abs(attackerPos.x - targetPos.x) + Math.abs(attackerPos.y - targetPos.y);
        if (dist > 1) return { status: 'MISS', error: 'Too far' };

        const damage = Math.max(0, Math.floor(Math.random() * (attacker.attributes.attack + 1)) - (target.attributes.defence || 0));
        target.attributes.current_health = Math.max(0, target.attributes.current_health - damage);

        let entityRemoved = false;
        if (target.attributes.current_health <= 0 && target.type !== 'seeker') {
            this.removeEntity(targetPrivateUuid);
            entityRemoved = true;
        } else if (target.attributes.current_health <= 0 && target.type === 'seeker') {
            this.respawnSeeker(targetPrivateUuid);
        }

        this.savePersistentData();

        return {
            type: 'attack',
            status: 'OK',
            damage,
            target_remaining_health: target.attributes.current_health,
            entity_removed: entityRemoved
        };
    }

    handleUnlock(message) {
        const { target_public_uuid, unlocker_private_uuid } = message;
        const unlocker = this.users.get(unlocker_private_uuid);
        if (!unlocker) return { status: 'FAIL' };

        let targetPrivateUuid = null;
        for (const [uuid, user] of this.users.entries()) {
            if (user.public_uuid === target_public_uuid) {
                targetPrivateUuid = uuid;
                break;
            }
        }

        const target = this.users.get(targetPrivateUuid);
        if (!target || target.type !== 'chest') return { status: 'FAIL' };

        const loot = target.attributes;
        unlocker.attributes.bits += loot.bits || 0;
        unlocker.attributes.attack += loot.attack || 0;
        unlocker.attributes.defence += loot.defence || 0;
        unlocker.attributes.max_health += loot.max_health || 0;
        unlocker.attributes.heal_items += loot.heal_items || 0;

        this.removeEntity(targetPrivateUuid);
        this.savePersistentData();

        return { type: 'unlock', status: 'OK', loot };
    }

    // --- Logic Helpers ---

    generateMap(id) {
        const width = 100;
        const height = 100;
        const grid = Array.from({ length: height }, () => Array(width).fill('X'));
        const rooms = [];
        const numRooms = 15 + Math.floor(Math.random() * 20);

        for (let i = 0; i < numRooms; i++) {
            const w = 3 + Math.floor(Math.random() * 10);
            const h = 3 + Math.floor(Math.random() * 10);
            const x = Math.floor(Math.random() * (width - w - 2)) + 1;
            const y = Math.floor(Math.random() * (height - h - 2)) + 1;

            for (let ry = y; ry < y + h; ry++) {
                for (let rx = x; rx < x + w; rx++) {
                    grid[ry][rx] = '_';
                }
            }
            rooms.push({ x: Math.floor(x + w / 2), y: Math.floor(y + h / 2) });
        }

        for (let i = 0; i < rooms.length - 1; i++) {
            const start = rooms[i];
            const end = rooms[i + 1];
            for (let cx = Math.min(start.x, end.x); cx <= Math.max(start.x, end.x); cx++) grid[start.y][cx] = '_';
            for (let cy = Math.min(start.y, end.y); cy <= Math.max(start.y, end.y); cy++) grid[cy][end.x] = '_';
        }

        return { id, grid: grid.map(row => row.join('')), version: 2 };
    }

    spawnTeleportIfNeeded(mapId, grid) {
        const entities = this.mapEntities.get(mapId) || new Set();
        let hasTeleport = false;
        for (const uuid of entities) {
            if (this.positions.get(uuid)?.type === 'teleport') {
                hasTeleport = true;
                break;
            }
        }

        if (!hasTeleport) {
            const freeSpots = [];
            for (let y = 0; y < grid.length; y++) {
                for (let x = 0; x < grid[y].length; x++) {
                    if (grid[y][x] === '_') freeSpots.push({ x, y });
                }
            }

            if (freeSpots.length > 0) {
                const spot = freeSpots[Math.floor(Math.random() * freeSpots.length)];
                const priv = self.crypto.randomUUID();
                const pub = self.crypto.randomUUID();
                this.users.set(priv, { type: 'teleport', public_uuid: pub, attributes: {} });
                this.positions.set(priv, { private_uuid: priv, public_uuid: pub, x: spot.x, y: spot.y, map_id: mapId, type: 'teleport' });
                let set = this.mapEntities.get(mapId);
                if (!set) { set = new Set(); this.mapEntities.set(mapId, set); }
                set.add(priv);
            }
        }
    }

    removeEntity(uuid) {
        const pos = this.positions.get(uuid);
        if (pos) {
            const set = this.mapEntities.get(pos.map_id);
            if (set) set.delete(uuid);
        }
        this.positions.delete(uuid);
        this.users.delete(uuid);
    }

    respawnSeeker(uuid) {
        const user = this.users.get(uuid);
        if (!user) return;
        this.removeEntity(uuid);
        // Simplified respawn: just put back in users and let them request map 1
        this.users.set(uuid, user);
    }

    // --- Loops ---

    startLoops() {
        this.startEntitiesSpawner();
        this.startEntitiesAI();
        this.startFilterMovementAI();
    }

    startEntitiesSpawner() {
        const delay = Math.floor(Math.random() * (this.spawnerMaxDelay - this.spawnerMinDelay)) + this.spawnerMinDelay;
        setTimeout(() => {
            if (!this._isConnected) return;
            this.spawnRandomEntity();
            this.startEntitiesSpawner();
        }, delay);
    }

    spawnRandomEntity() {
        const seekers = Array.from(this.positions.values()).filter(p => p.type === 'seeker');
        if (seekers.length === 0) return;

        const seeker = seekers[Math.floor(Math.random() * seekers.length)];
        const map = this.maps.get(seeker.map_id);
        if (!map) return;

        const set = this.mapEntities.get(seeker.map_id);
        if (set && set.size >= 20) return;

        const grid = map.grid;
        const range = 3;
        const validSpots = [];
        for (let y = Math.max(0, seeker.y - range); y <= Math.min(99, seeker.y + range); y++) {
            for (let x = Math.max(0, seeker.x - range); x <= Math.min(99, seeker.x + range); x++) {
                if (grid[y][x] === '_') validSpots.push({ x, y });
            }
        }

        if (validSpots.length > 0) {
            const spot = validSpots[Math.floor(Math.random() * validSpots.length)];
            const priv = self.crypto.randomUUID();
            const pub = self.crypto.randomUUID();
            const isChest = Math.random() < 0.2;
            const type = isChest ? 'chest' : 'filter';
            const mapIdx = parseInt(seeker.map_id);

            const entity = {
                private_uuid: priv,
                public_uuid: pub,
                type,
                attributes: {
                    bits: Math.floor(Math.random() * mapIdx * 2) + 1,
                    attack: Math.floor(Math.random() * mapIdx),
                    defence: Math.floor(Math.random() * mapIdx),
                    max_health: Math.max(1, Math.floor(Math.random() * mapIdx)),
                    heal_items: isChest && Math.random() < 0.5 ? 1 : 0
                }
            };
            entity.attributes.current_health = entity.attributes.max_health;

            this.users.set(priv, entity);
            this.positions.set(priv, { private_uuid: priv, public_uuid: pub, x: spot.x, y: spot.y, map_id: seeker.map_id, type });
            set.add(priv);
        }
    }

    startEntitiesAI() {
        setTimeout(() => {
            if (!this._isConnected) return;
            this.resolveAI();
            this.startEntitiesAI();
        }, this.aiLoopDelay);
    }

    resolveAI() {
        const allPos = Array.from(this.positions.values());
        const seekers = allPos.filter(p => p.type === 'seeker');
        const filters = allPos.filter(p => p.type === 'filter');

        for (const seekerPos of seekers) {
            for (const filterPos of filters) {
                if (seekerPos.map_id !== filterPos.map_id) continue;
                const dist = Math.abs(seekerPos.x - filterPos.x) + Math.abs(seekerPos.y - filterPos.y);
                if (dist === 1) {
                    const seeker = this.users.get(seekerPos.private_uuid);
                    const filter = this.users.get(filterPos.private_uuid);
                    const damage = Math.max(0, Math.floor(Math.random() * (filter.attributes.attack + 1)) - seeker.attributes.defence);
                    if (damage > 0) {
                        seeker.attributes.current_health = Math.max(0, seeker.attributes.current_health - damage);
                        if (seeker.attributes.current_health <= 0) this.respawnSeeker(seekerPos.private_uuid);
                        this.savePersistentData();
                    }
                }
            }
        }
    }

    startFilterMovementAI() {
        setTimeout(() => {
            if (!this._isConnected) return;
            this.moveFilters();
            this.startFilterMovementAI();
        }, this.movementLoopDelay);
    }

    moveFilters() {
        const filters = Array.from(this.positions.values()).filter(p => p.type === 'filter');
        for (const filter of filters) {
            const map = this.maps.get(filter.map_id);
            if (!map) continue;
            const grid = map.grid;
            const moves = [
                { x: filter.x + 1, y: filter.y }, { x: filter.x - 1, y: filter.y },
                { x: filter.x, y: filter.y + 1 }, { x: filter.x, y: filter.y - 1 }
            ].filter(m => m.x >= 0 && m.x < 100 && m.y >= 0 && m.y < 100 && grid[m.y][m.x] !== 'X');

            if (moves.length > 0) {
                const move = moves[Math.floor(Math.random() * moves.length)];
                filter.x = move.x;
                filter.y = move.y;
            }
        }
    }

    // --- GameServer Overrides ---

    onMessage(callback) { this.messageCallback = callback; }
    onOpen(callback) { this.openCallback = callback; }
    onClose(callback) { this.closeCallback = callback; }
    onError(callback) { this.errorCallback = callback; }
    get isConnected() { return this._isConnected; }
}
