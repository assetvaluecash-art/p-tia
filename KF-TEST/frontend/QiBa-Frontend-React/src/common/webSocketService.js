class WebSocketService {
    constructor() {
        this.socket = null;
        this.listeners = {};
    }

    connect(url) {
        if (this.socket) {
            this.disconnect();
        }

        this.socket = new WebSocket(url);

        this.socket.onopen = () => this._emit('open');

        this.socket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                this._emit('message', data);
            } catch (err) {
                console.error('WS parse error:', err);
            }
        };

        this.socket.onerror = (error) => {
            this._emit('error', error);
        };

        this.socket.onclose = () => {
            this._emit('close');
        };
    }

    send(payload) {
        if (this.socket?.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(payload));
        }
    }

    disconnect() {
        if (this.socket) {
            this.socket.close();
            this.socket = null;
        }
    }

    on(event, callback) {
        if (!this.listeners[event]) {
            this.listeners[event] = [];
        }
        this.listeners[event].push(callback);
    }

    off(event) {
        if (this.listeners[event]) {
            delete this.listeners[event];
        }
    }

    clearListeners() {
        this.listeners = {};
    }

    _emit(event, data) {
        (this.listeners[event] || []).forEach(cb => cb(data));
    }
}

const webSocketService = new WebSocketService();
export default webSocketService;