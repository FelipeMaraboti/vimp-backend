import { Socket } from 'net';
import { TurnstileDriver, TurnstileEvent } from './TurnstileDriver';

export class GenericDriver implements TurnstileDriver {
    name = 'GENERIC_TCP';

    // Protocolo: SECRET;TURNSTILE_ID;ACCESS_CODE
    parse(data: Buffer, socket: Socket): TurnstileEvent[] {
        const rawMessage = data.toString().trim();
        const parts = rawMessage.split(';');

        if (parts.length < 3) return [];

        const [secret, identifier, accessCode] = parts as [string, string, string];

        return [{
            type: 'PASSWORD',
            identifier: identifier || "UNKNOWN",
            payload: accessCode || ""
        }];
    }

    buildReleaseCommand(side: 'ENTRY' | 'EXIT' | 'BOTH'): string {
        return `OK;ACCESS_GRANTED\n`;
    }
}
