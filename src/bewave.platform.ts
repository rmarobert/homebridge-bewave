import {
  API,
  DynamicPlatformPlugin,
  Logger,
  PlatformAccessory,
  PlatformConfig,
} from 'homebridge';
import * as net from 'net';

import { PLATFORM_NAME, PLUGIN_NAME } from './settings';
import { BeWaveAccessory } from './bewave.accessory';
import { BeWavePlatformConfig, BeWaveDeviceConfig } from './bewave.types';

const DEFAULT_PORT = 5000;

export class BeWavePlatform implements DynamicPlatformPlugin {
  public readonly Service;
  public readonly Characteristic;

  private accessories: Map<string, BeWaveAccessory> = new Map();
  private cachedAccessories: Map<string, PlatformAccessory> = new Map();
  private servers: Map<number, net.Server> = new Map();

  constructor(
    public readonly log: Logger,
    public readonly config: PlatformConfig,
    public readonly api: API,
  ) {
    this.Service = this.api.hap.Service;
    this.Characteristic = this.api.hap.Characteristic;

    this.api.on('didFinishLaunching', () => {
      this.log.info('BeWave platform gestart');

      const conf = this.config as BeWavePlatformConfig;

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

  configureAccessory(accessory: PlatformAccessory) {
    this.log.info(`Cached accessoire gevonden: ${accessory.displayName}`);
    this.cachedAccessories.set(accessory.UUID, accessory);
  }

  private setupDevices(config: BeWavePlatformConfig) {
    for (const device of config.devices || []) {
      if (!device.name || !device.commandOn) {
        this.log.error(
          `Device overgeslagen: name en commandOn zijn verplicht. Ontvangen: ${JSON.stringify(device)}`,
        );
        continue;
      }

      const uniqueKey = this.getDeviceKey(device);
      const uuid = this.api.hap.uuid.generate(uniqueKey);

      let accessory = this.cachedAccessories.get(uuid);

      if (accessory) {
        this.log.info(`Bestaand accessoire hergebruikt: ${device.name}`);
      } else {
        this.log.info(`Nieuw accessoire aanmaken: ${device.name}`);
        accessory = new this.api.platformAccessory(device.name, uuid);

        this.api.registerPlatformAccessories(
          PLUGIN_NAME,
          PLATFORM_NAME,
          [accessory],
        );
      }

      accessory.context.device = device;

      const bewaveAccessory = new BeWaveAccessory(this, accessory);
      this.accessories.set(uniqueKey, bewaveAccessory);

      const hasFeedback = this.hasFeedback(device);
      const listenPort = device.listenPort ?? DEFAULT_PORT;

      if (hasFeedback) {
        this.log.info(
          `${device.name} -> feedback actief (luistert op poort ${listenPort})`,
        );
      } else {
        this.log.info(
          `${device.name} -> momentary gedrag (geen feedbackberichten ingesteld)`,
        );
      }

      if (!device.id) {
        this.log.warn(
          `${device.name} heeft geen id; fallback sleutel wordt gebruikt voor stabiele UUID`,
        );
      }

      if (device.listenPort && !hasFeedback) {
        this.log.warn(
          `${device.name} heeft wel listenPort ingesteld maar geen onMessage/offMessage; listenPort wordt genegeerd`,
        );
      }
    }
  }

  private startListeners(config: BeWavePlatformConfig) {
    const feedbackDevices = (config.devices || []).filter(device =>
      this.hasFeedback(device),
    );

    const ports = [
      ...new Set(
        feedbackDevices.map(device => device.listenPort ?? DEFAULT_PORT),
      ),
    ];

    for (const port of ports) {
      if (this.servers.has(port)) {
        continue;
      }

      const server = net.createServer(socket => {
        this.log.info(
          `BeWave connectie op poort ${port} vanaf ${socket.remoteAddress}:${socket.remotePort}`,
        );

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

  private handleIncomingMessage(port: number, message: string) {
    const conf = this.config as BeWavePlatformConfig;

    const matchedDevice = (conf.devices || []).find(device => {
      if (!this.hasFeedback(device)) {
        return false;
      }

      const devicePort = device.listenPort ?? DEFAULT_PORT;

      return (
        devicePort === port &&
        (message === device.onMessage || message === device.offMessage)
      );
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

  public sendCommand(command: string): Promise<void> {
    const conf = this.config as BeWavePlatformConfig;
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

      const done = (err?: Error) => {
        if (finished) {
          return;
        }
        finished = true;

        if (err) {
          reject(err);
        } else {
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
            this.log.error(
              `Schrijffout naar ${host}:${targetPort}: ${writeErr.message}`,
            );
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

  private hasFeedback(device: BeWaveDeviceConfig): boolean {
    return !!device.onMessage && !!device.offMessage;
  }

  private getDeviceKey(device: BeWaveDeviceConfig): string {
    if (device.id !== undefined && device.id !== null && device.id !== '') {
      return `bewave-device-${device.id}`;
    }

    return `bewave-device-${device.name}-${device.commandOn}`;
  }
}