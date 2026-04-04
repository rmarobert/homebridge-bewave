import { PlatformConfig } from 'homebridge';
export interface BeWaveDeviceConfig {
    id?: string | number;
    name: string;
    listenPort?: number;
    commandOn: string;
    onMessage?: string;
    offMessage?: string;
}
export interface BeWavePlatformConfig extends PlatformConfig {
    host: string;
    devices?: BeWaveDeviceConfig[];
}
