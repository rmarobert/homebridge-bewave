import { EventEmitter } from 'events';
export declare class BeWaveTcpClient extends EventEmitter {
    private host;
    private port;
    private socket?;
    private buffer;
    constructor(host: string, port: number);
    connect(): void;
    send(message: string): void;
}
