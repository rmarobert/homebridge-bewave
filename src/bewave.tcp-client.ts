import net from 'net';
import { EventEmitter } from 'events';

export class BeWaveTcpClient extends EventEmitter {
  private socket?: net.Socket;
  private buffer = '';

  constructor(
    private host: string,
    private port: number,
  ) {
    super();
  }

  connect() {
    this.socket = new net.Socket();

    this.socket.connect(this.port, this.host, () => {
      this.emit('connected');
    });

    this.socket.on('data', (data: Buffer) => {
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

  send(message: string) {
    this.socket?.write(message + '\n');
  }
}