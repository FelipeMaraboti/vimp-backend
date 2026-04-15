import { WebSocket } from 'ws';

export class WebsocketRegistry {
    private static instance: WebsocketRegistry;
    private clients = new Set<WebSocket>();

    private constructor() {}

    public static getInstance(): WebsocketRegistry {
        if (!WebsocketRegistry.instance) {
            WebsocketRegistry.instance = new WebsocketRegistry();
        }
        return WebsocketRegistry.instance;
    }

    add(client: WebSocket) {
        this.clients.add(client);
    }

    remove(client: WebSocket) {
        this.clients.delete(client);
    }

    broadcast(event: string, data: any) {
        const message = JSON.stringify({ event, data });
        for (const client of this.clients) {
            if (client.readyState === 1) { // OPEN
                client.send(message);
            }
        }
    }
}

