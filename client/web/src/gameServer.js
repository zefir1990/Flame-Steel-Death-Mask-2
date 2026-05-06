export class GameServer {
    constructor() {
        if (this.constructor === GameServer) {
            throw new TypeError('Abstract class "GameServer" cannot be instantiated directly.');
        }
    }

    connect() {
        throw new Error('Method "connect()" must be implemented.');
    }

    serverName() {
        throw new Error('Method "serverName()" must be implemented.');
    }

    send(message) {
        throw new Error('Method "send(message)" must be implemented.');
    }

    onMessage(callback) {
        throw new Error('Method "onMessage(callback)" must be implemented.');
    }

    onOpen(callback) {
        throw new Error('Method "onOpen(callback)" must be implemented.');
    }

    onClose(callback) {
        throw new Error('Method "onClose(callback)" must be implemented.');
    }

    onError(callback) {
        throw new Error('Method "onError(callback)" must be implemented.');
    }

    get isConnected() {
        throw new Error('Getter "isConnected" must be implemented.');
    }

    // High-level API methods (Optional but good for abstraction)
    register(privateUuid, entityType) {
        this.send({
            type: "register",
            private_uuid: privateUuid,
            entity_type: entityType
        });
    }

    requestMap(mapId, privateUuid) {
        this.send({
            type: "map",
            id: mapId,
            private_uuid: privateUuid
        });
    }

    teleport(mapId, x, y, privateUuid) {
        this.send({
            type: "teleport",
            map_id: mapId,
            x: x,
            y: y,
            private_uuid: privateUuid
        });
    }

    requestEntities(mapId, privateUuid) {
        this.send({
            type: "entities",
            map_id: mapId,
            private_uuid: privateUuid
        });
    }

    requestAttributes(privateUuid) {
        this.send({
            type: "attributes",
            private_uuid: privateUuid
        });
    }

    heal(privateUuid) {
        this.send({
            type: "heal",
            private_uuid: privateUuid
        });
    }

    attack(targetPublicUuid, attackerPrivateUuid) {
        this.send({
            type: "attack",
            target_public_uuid: targetPublicUuid,
            attacker_private_uuid: attackerPrivateUuid
        });
    }

    unlock(targetPublicUuid, unlockerPrivateUuid) {
        this.send({
            type: "unlock",
            target_public_uuid: targetPublicUuid,
            unlocker_private_uuid: unlockerPrivateUuid
        });
    }
}
