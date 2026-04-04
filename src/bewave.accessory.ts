import { PlatformAccessory, Service } from 'homebridge';
import { BeWavePlatform } from './bewave.platform';
import { BeWaveDeviceConfig } from './bewave.types';

const MOMENTARY_RESET_MS = 800;

export class BeWaveAccessory {
  private service: Service;
  private device: BeWaveDeviceConfig;
  private state = false;
  private readonly hasFeedback: boolean;

  constructor(
    private readonly platform: BeWavePlatform,
    private readonly accessory: PlatformAccessory,
  ) {
    this.device = this.accessory.context.device as BeWaveDeviceConfig;
    this.hasFeedback = !!this.device.onMessage && !!this.device.offMessage;

    this.platform.log.info(`Accessory init: ${this.device.name}`);
    this.accessory.displayName = this.device.name;

    // Accessory informatie (zichtbaar in HomeKit)
    this.accessory
      .getService(this.platform.Service.AccessoryInformation)!
      .setCharacteristic(this.platform.Characteristic.Manufacturer, 'Satel')
      .setCharacteristic(this.platform.Characteristic.Model, 'Be Wave Device')
      .setCharacteristic(
        this.platform.Characteristic.SerialNumber,
        `bewave-${this.device.id ?? this.device.name}`,
      )
      .setCharacteristic(
        this.platform.Characteristic.FirmwareRevision,
        '1.0.6',
      );

    this.service =
      this.accessory.getService(this.platform.Service.Switch) ||
      this.accessory.addService(
        this.platform.Service.Switch,
        this.device.name,
      );

    this.service.setCharacteristic(
      this.platform.Characteristic.Name,
      this.device.name,
    );

    this.service
      .getCharacteristic(this.platform.Characteristic.On)
      .onSet(this.setOn.bind(this))
      .onGet(this.getOn.bind(this));
  }

  async setOn(value: unknown): Promise<void> {
    const newState = value as boolean;

    this.platform.log.info(
      `${this.device.name} -> setOn(${newState ? 'AAN' : 'UIT'})`,
    );

    try {
      await this.platform.sendCommand(this.device.commandOn);

      this.platform.log.info(
        `${this.device.name} trigger verstuurd: "${this.device.commandOn}"`,
      );
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);
      this.platform.log.error(
        `${this.device.name} trigger mislukt: ${message}`,
      );
      throw error;
    }

    if (this.hasFeedback) {
      this.platform.log.info(
        `${this.device.name} wacht op status vanuit BeWave`,
      );
      return;
    }

    // Geen feedback: lokaal momentary gedrag
    this.state = true;
    this.service.updateCharacteristic(
      this.platform.Characteristic.On,
      true,
    );

    setTimeout(() => {
      this.state = false;
      this.service.updateCharacteristic(
        this.platform.Characteristic.On,
        false,
      );

      this.platform.log.info(
        `${this.device.name} momentary reset -> UIT`,
      );
    }, MOMENTARY_RESET_MS);
  }

  getOn(): boolean {
    return this.state;
  }

  updateState(state: boolean) {
    if (!this.hasFeedback) {
      this.platform.log.debug?.(
        `${this.device.name} ontving statusupdate zonder feedbackconfig; genegeerd`,
      );
      return;
    }

    this.state = state;
    this.service.updateCharacteristic(
      this.platform.Characteristic.On,
      state,
    );

    this.platform.log.info(
      `${this.device.name} status bijgewerkt -> ${
        state ? 'AAN' : 'UIT'
      }`,
    );
  }
}