import { GameServer } from "./gameServer.js";

export class WebSocketsGameServer extends GameServer {
    constructor() {
        super();
        this.socket = null;
        this.isConnecting = false;
        this.messageCallback = null;
        this.openCallback = null;
        this.closeCallback = null;
        this.errorCallback = null;
    }

    serverName() {
        return "Multiplayer";
    }

    connect() {
        if (this.isConnecting || (this.socket && this.socket.readyState === WebSocket.OPEN)) {
            return;
        }

        if (this.socket) {
            this.socket.onclose = null;
            this.socket.onerror = null;
            this.socket.onmessage = null;
            this.socket.onopen = null;
            this.socket.close();
        }

        this.isConnecting = true;
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        let path = window.location.pathname;
        if (path.endsWith('.html')) {
            path = path.substring(0, path.lastIndexOf('/'));
        }
        if (!path.endsWith('/')) {
            path += '/';
        }
        const wsUrl = `${protocol}//${window.location.host}${path}socket`;

        this.socket = new WebSocket(wsUrl);

        this.socket.onopen = () => {
            this.isConnecting = false;
            if (this.openCallback) this.openCallback(wsUrl);
        };

        this.socket.onmessage = (event) => {
            if (this.messageCallback) {
                try {
                    const data = JSON.parse(event.data);
                    this.messageCallback(data, event.data);
                } catch (e) {
                    this.messageCallback(null, event.data);
                }
            }
        };

        this.socket.onclose = () => {
            this.isConnecting = false;
            if (this.closeCallback) this.closeCallback();
        };

        this.socket.onerror = (error) => {
            this.isConnecting = false;
            if (this.errorCallback) this.errorCallback(error);
            this.socket.close();
        };
    }

    send(message) {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(message));
        } else {
            console.warn("WebSocketsGameServer: Cannot send message, socket not open.", message);
        }
    }

    onMessage(callback) {
        this.messageCallback = callback;
    }

    onOpen(callback) {
        this.openCallback = callback;
    }

    onClose(callback) {
        this.closeCallback = callback;
    }

    onError(callback) {
        this.errorCallback = callback;
    }

    get isConnected() {
        return this.socket && this.socket.readyState === WebSocket.OPEN;
    }
}
