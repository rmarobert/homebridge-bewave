import { PlatformAccessory } from 'homebridge';
import { BeWavePlatform } from './bewave.platform';
export declare class BeWaveAccessory {
    private readonly platform;
    private readonly accessory;
    private service;
    private device;
    private state;
    private readonly hasFeedback;
    constructor(platform: BeWavePlatform, accessory: PlatformAccessory);
    setOn(value: unknown): Promise<void>;
    getOn(): boolean;
    updateState(state: boolean): void;
}
