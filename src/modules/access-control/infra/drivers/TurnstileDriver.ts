import { Socket } from 'net';

export interface TurnstileEvent {
    type: 'PASSWORD' | 'BIOMETRY_VALID' | 'BIOMETRY_INVALID' | 'ACCESS_GRANTED' | 'PING' | 'UNKNOWN';
    identifier: string; // ID da catraca
    payload?: string;   // Senha, ID Biométrico, etc.
}

export interface TurnstileDriver {
    name: string;
    parse(data: Buffer, socket: Socket): TurnstileEvent[];
    buildReleaseCommand(side: 'ENTRY' | 'EXIT' | 'BOTH'): Buffer | string;
}
