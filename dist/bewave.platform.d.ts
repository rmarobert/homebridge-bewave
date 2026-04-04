import { API, DynamicPlatformPlugin, Logger, PlatformAccessory, PlatformConfig } from 'homebridge';
export declare class BeWavePlatform implements DynamicPlatformPlugin {
    readonly log: Logger;
    readonly config: PlatformConfig;
    readonly api: API;
    readonly Service: typeof import("homebridge").Service;
    readonly Characteristic: typeof import("homebridge").Characteristic;
    private accessories;
    private cachedAccessories;
    private servers;
    constructor(log: Logger, config: PlatformConfig, api: API);
    configureAccessory(accessory: PlatformAccessory): void;
    private setupDevices;
    private startListeners;
    private handleIncomingMessage;
    sendCommand(command: string): Promise<void>;
    private hasFeedback;
    private getDeviceKey;
}
