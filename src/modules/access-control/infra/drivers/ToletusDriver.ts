import { Socket } from 'net';
import { TurnstileDriver, TurnstileEvent } from './TurnstileDriver';

export class ToletusDriver implements TurnstileDriver {
    name = 'TOLETUS_LITENET2';

    // Toletus usa pacotes de 20 bytes
    // Estrutura: [0x53] [CMD 2b LE] [DATA 16b] [0xC3]
    
    parse(data: Buffer, socket: Socket): TurnstileEvent[] {
        const events: TurnstileEvent[] = [];
        let offset = 0;

        while (offset + 20 <= data.length) {
            const prefix = data.readUInt8(offset);
            const suffix = data.readUInt8(offset + 19);

            if (prefix === 0x53 && suffix === 0xC3) {
                const command = data.readUInt16LE(offset + 1);
                const payload = data.subarray(offset + 3, offset + 19).toString('ascii').trim();
                
                // Mapeia o IP/Porta como identificador temporário se não houver ID no payload
                const ip = socket.remoteAddress?.replace(/^.*:/, '') || '0.0.0.0';
                const identifier = `TOLETUS_${ip}`;

                switch (command) {
                    case 0x0303:
                        events.push({ type: 'PASSWORD', identifier, payload });
                        break;
                    case 0x0306:
                        events.push({ type: 'BIOMETRY_VALID', identifier, payload });
                        break;
                    case 0x0307:
                        events.push({ type: 'BIOMETRY_INVALID', identifier });
                        break;
                    case 0x0100: // Keep alive / Ping (comum em alguns modelos)
                    case 0x0301: // Fim de giro (opcional)
                        events.push({ type: 'PING', identifier });
                        break;
                    default:
                        console.log(`[Toletus] Comando desconhecido: 0x${command.toString(16)}`);
                        events.push({ type: 'UNKNOWN', identifier });
                }
            }
            offset += 20;
        }

        return events;
    }

    buildReleaseCommand(side: 'ENTRY' | 'EXIT' | 'BOTH'): Buffer {
        const buffer = Buffer.alloc(20);
        buffer.writeUInt8(0x53, 0);   // Prefixo
        buffer.writeUInt8(0xC3, 19);  // Sufixo

        let cmd = 0x0001; // Entrada
        if (side === 'EXIT') cmd = 0x0002;
        if (side === 'BOTH') cmd = 0x0006;

        buffer.writeUInt16LE(cmd, 1);
        
        // Payload (16 bytes vazios ou mensagem)
        const msg = "ACESSO LIBERADO ";
        buffer.write(msg.substring(0, 16), 3, 16, 'ascii');

        return buffer;
    }
}
