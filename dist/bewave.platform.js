"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.BeWavePlatform = void 0;
const net = __importStar(require("net"));
const settings_1 = require("./settings");
const bewave_accessory_1 = require("./bewave.accessory");
const DEFAULT_PORT = 5000;
class BeWavePlatform {
    constructor(log, config, api) {
        this.log = log;
        this.config = config;
        this.api = api;
        this.accessories = new Map();
        this.cachedAccessories = new Map();
        this.servers = new Map();
        this.Service = this.api.hap.Service;
        this.Characteristic = this.api.hap.Characteristic;
        this.api.on('didFinishLaunching', () => {
            this.log.info('BeWave platform gestart');
            const conf = this.config;
            if (!conf.host || typeof conf.host !== 'string') {
                this.log.error('Geen geldige host ingesteld in config');
                return;
            }
            if (!conf.devices || conf.devices.length === 0) {
                this.log.warn('Geen devices gevonden in config');
                return;
            }
            this.setupDevices(conf);
            this.startListeners(conf);
        });
    }
    configureAccessory(accessory) {
        this.log.info(`Cached accessoire gevonden: ${accessory.displayName}`);
        this.cachedAccessories.set(accessory.UUID, accessory);
    }
    setupDevices(config) {
        var _a;
        for (const device of config.devices || []) {
            if (!device.name || !device.commandOn) {
                this.log.error(`Device overgeslagen: name en commandOn zijn verplicht. Ontvangen: ${JSON.stringify(device)}`);
                continue;
            }
            const uniqueKey = this.getDeviceKey(device);
            const uuid = this.api.hap.uuid.generate(uniqueKey);
            let accessory = this.cachedAccessories.get(uuid);
            if (accessory) {
                this.log.info(`Bestaand accessoire hergebruikt: ${device.name}`);
            }
            else {
                this.log.info(`Nieuw accessoire aanmaken: ${device.name}`);
                accessory = new this.api.platformAccessory(device.name, uuid);
                this.api.registerPlatformAccessories(settings_1.PLUGIN_NAME, settings_1.PLATFORM_NAME, [accessory]);
            }
            accessory.context.device = device;
            const bewaveAccessory = new bewave_accessory_1.BeWaveAccessory(this, accessory);
            this.accessories.set(uniqueKey, bewaveAccessory);
            const hasFeedback = this.hasFeedback(device);
            const listenPort = (_a = device.listenPort) !== null && _a !== void 0 ? _a : DEFAULT_PORT;
            if (hasFeedback) {
                this.log.info(`${device.name} -> feedback actief (luistert op poort ${listenPort})`);
            }
            else {
                this.log.info(`${device.name} -> momentary gedrag (geen feedbackberichten ingesteld)`);
            }
            if (!device.id) {
                this.log.warn(`${device.name} heeft geen id; fallback sleutel wordt gebruikt voor stabiele UUID`);
            }
            if (device.listenPort && !hasFeedback) {
                this.log.warn(`${device.name} heeft wel listenPort ingesteld maar geen onMessage/offMessage; listenPort wordt genegeerd`);
            }
        }
    }
    startListeners(config) {
        const feedbackDevices = (config.devices || []).filter(device => this.hasFeedback(device));
        const ports = [
            ...new Set(feedbackDevices.map(device => { var _a; return (_a = device.listenPort) !== null && _a !== void 0 ? _a : DEFAULT_PORT; })),
        ];
        for (const port of ports) {
            if (this.servers.has(port)) {
                continue;
            }
            const server = net.createServer(socket => {
                this.log.info(`BeWave connectie op poort ${port} vanaf ${socket.remoteAddress}:${socket.remotePort}`);
                socket.on('data', data => {
                    const message = data.toString().trim();
                    this.log.info(`Poort ${port} ontving: "${message}"`);
                    this.handleIncomingMessage(port, message);
                });
                socket.on('error', err => {
                    this.log.error(`Socket fout op poort ${port}: ${err.message}`);
                });
            });
            server.on('error', err => {
                this.log.error(`Server fout op poort ${port}: ${err.message}`);
            });
            server.listen(port, () => {
                this.log.info(`Luistert op TCP poort ${port}`);
            });
            this.servers.set(port, server);
        }
    }
    handleIncomingMessage(port, message) {
        const conf = this.config;
        const matchedDevice = (conf.devices || []).find(device => {
            var _a;
            if (!this.hasFeedback(device)) {
                return false;
            }
            const devicePort = (_a = device.listenPort) !== null && _a !== void 0 ? _a : DEFAULT_PORT;
            return (devicePort === port &&
                (message === device.onMessage || message === device.offMessage));
        });
        if (!matchedDevice) {
            this.log.warn(`Geen match voor bericht "${message}" op poort ${port}`);
            return;
        }
        const uniqueKey = this.getDeviceKey(matchedDevice);
        const accessory = this.accessories.get(uniqueKey);
        if (!accessory) {
            this.log.warn(`Geen accessoire gevonden voor device ${matchedDevice.name}`);
            return;
        }
        const state = message === matchedDevice.onMessage;
        accessory.updateState(state);
        this.log.info(`${matchedDevice.name} -> ${state ? 'AAN' : 'UIT'}`);
    }
    sendCommand(command) {
        const conf = this.config;
        const host = conf.host;
        const targetPort = DEFAULT_PORT;
        if (!host || typeof host !== 'string') {
            const error = 'Geen geldige host ingesteld in config';
            this.log.error(error);
            return Promise.reject(new Error(error));
        }
        return new Promise((resolve, reject) => {
            const client = new net.Socket();
            let finished = false;
            const done = (err) => {
                if (finished) {
                    return;
                }
                finished = true;
                if (err) {
                    reject(err);
                }
                else {
                    resolve();
                }
            };
            client.setNoDelay(true);
            client.setTimeout(2000);
            client.connect(targetPort, host, () => {
                const payload = `${command}\r\n`;
                this.log.info(`Verstuur naar ${host}:${targetPort} -> "${payload.trim()}"`);
                client.write(payload, writeErr => {
                    if (writeErr) {
                        this.log.error(`Schrijffout naar ${host}:${targetPort}: ${writeErr.message}`);
                        client.destroy();
                        done(writeErr);
                        return;
                    }
                    setTimeout(() => {
                        client.end();
                    }, 400);
                });
            });
            client.on('timeout', () => {
                const err = new Error(`Timeout bij versturen naar ${host}:${targetPort}`);
                this.log.error(err.message);
                client.destroy();
                done(err);
            });
            client.on('error', err => {
                this.log.error(`Fout bij versturen naar ${host}:${targetPort}: ${err.message}`);
                done(err);
            });
            client.on('close', hadError => {
                this.log.info(`Verbinding naar ${host}:${targetPort} gesloten`);
                if (!hadError) {
                    done();
                }
            });
        });
    }
    hasFeedback(device) {
        return !!device.onMessage && !!device.offMessage;
    }
    getDeviceKey(device) {
        if (device.id !== undefined && device.id !== null && device.id !== '') {
            return `bewave-device-${device.id}`;
        }
        return `bewave-device-${device.name}-${device.commandOn}`;
    }
}
exports.BeWavePlatform = BeWavePlatform;
