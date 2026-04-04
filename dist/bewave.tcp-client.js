"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.BeWaveTcpClient = void 0;
const net_1 = __importDefault(require("net"));
const events_1 = require("events");
class BeWaveTcpClient extends events_1.EventEmitter {
    constructor(host, port) {
        super();
        this.host = host;
        this.port = port;
        this.buffer = '';
    }
    connect() {
        this.socket = new net_1.default.Socket();
        this.socket.connect(this.port, this.host, () => {
            this.emit('connected');
        });
        this.socket.on('data', (data) => {
            const text = data.toString('utf8');
            this.buffer += text;
            let index;
            while ((index = this.buffer.indexOf('\n')) >= 0) {
                const message = this.buffer.slice(0, index).trim();
                this.buffer = this.buffer.slice(index + 1);
                if (message) {
                    this.emit('message', message);
                }
            }
        });
        this.socket.on('close', () => {
            this.emit('disconnected');
            setTimeout(() => this.connect(), 5000);
        });
        this.socket.on('error', (error) => {
            this.emit('error', error);
        });
    }
    send(message) {
        var _a;
        (_a = this.socket) === null || _a === void 0 ? void 0 : _a.write(message + '\n');
    }
}
exports.BeWaveTcpClient = BeWaveTcpClient;
