import { Socket } from 'net';
import { TurnstileDriver } from './TurnstileDriver';

interface ConnectionEntry {
    socket: Socket;
    driver: TurnstileDriver;
    lastSeen: Date;
    gymId?: number;
}

export class ConnectionRegistry {
    private static instance: ConnectionRegistry;
    private connections = new Map<string, ConnectionEntry>();

    private constructor() {}

    public static getInstance(): ConnectionRegistry {
        if (!ConnectionRegistry.instance) {
            ConnectionRegistry.instance = new ConnectionRegistry();
        }
        return ConnectionRegistry.instance;
    }

    register(identifier: string, socket: Socket, driver: TurnstileDriver) {
        this.connections.set(identifier, {
            socket,
            driver,
            lastSeen: new Date()
        });
        console.log(`[Registry] Catraca ${identifier} registrada via ${driver.name}`);
    }

    unregister(socket: Socket) {
        for (const [id, entry] of this.connections.entries()) {
            if (entry.socket === socket) {
                this.connections.delete(id);
                console.log(`[Registry] Catraca ${id} removida`);
                break;
            }
        }
    }

    get(identifier: string): ConnectionEntry | undefined {
        return this.connections.get(identifier);
    }

    list() {
        return Array.from(this.connections.keys());
    }
}
