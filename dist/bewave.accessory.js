"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BeWaveAccessory = void 0;
const MOMENTARY_RESET_MS = 800;
class BeWaveAccessory {
    constructor(platform, accessory) {
        var _a;
        this.platform = platform;
        this.accessory = accessory;
        this.state = false;
        this.device = this.accessory.context.device;
        this.hasFeedback = !!this.device.onMessage && !!this.device.offMessage;
        this.platform.log.info(`Accessory init: ${this.device.name}`);
        this.accessory.displayName = this.device.name;
        // Accessory informatie (zichtbaar in HomeKit)
        this.accessory
            .getService(this.platform.Service.AccessoryInformation)
            .setCharacteristic(this.platform.Characteristic.Manufacturer, 'Satel')
            .setCharacteristic(this.platform.Characteristic.Model, 'Be Wave Device')
            .setCharacteristic(this.platform.Characteristic.SerialNumber, `bewave-${(_a = this.device.id) !== null && _a !== void 0 ? _a : this.device.name}`)
            .setCharacteristic(this.platform.Characteristic.FirmwareRevision, '1.0.6');
        this.service =
            this.accessory.getService(this.platform.Service.Switch) ||
                this.accessory.addService(this.platform.Service.Switch, this.device.name);
        this.service.setCharacteristic(this.platform.Characteristic.Name, this.device.name);
        this.service
            .getCharacteristic(this.platform.Characteristic.On)
            .onSet(this.setOn.bind(this))
            .onGet(this.getOn.bind(this));
    }
    async setOn(value) {
        const newState = value;
        this.platform.log.info(`${this.device.name} -> setOn(${newState ? 'AAN' : 'UIT'})`);
        try {
            await this.platform.sendCommand(this.device.commandOn);
            this.platform.log.info(`${this.device.name} trigger verstuurd: "${this.device.commandOn}"`);
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            this.platform.log.error(`${this.device.name} trigger mislukt: ${message}`);
            throw error;
        }
        if (this.hasFeedback) {
            this.platform.log.info(`${this.device.name} wacht op status vanuit BeWave`);
            return;
        }
        // Geen feedback: lokaal momentary gedrag
        this.state = true;
        this.service.updateCharacteristic(this.platform.Characteristic.On, true);
        setTimeout(() => {
            this.state = false;
            this.service.updateCharacteristic(this.platform.Characteristic.On, false);
            this.platform.log.info(`${this.device.name} momentary reset -> UIT`);
        }, MOMENTARY_RESET_MS);
    }
    getOn() {
        return this.state;
    }
    updateState(state) {
        var _a, _b;
        if (!this.hasFeedback) {
            (_b = (_a = this.platform.log).debug) === null || _b === void 0 ? void 0 : _b.call(_a, `${this.device.name} ontving statusupdate zonder feedbackconfig; genegeerd`);
            return;
        }
        this.state = state;
        this.service.updateCharacteristic(this.platform.Characteristic.On, state);
        this.platform.log.info(`${this.device.name} status bijgewerkt -> ${state ? 'AAN' : 'UIT'}`);
    }
}
exports.BeWaveAccessory = BeWaveAccessory;
