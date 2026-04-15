interface PendingBiometry {
    membershipId: number;
    gymId: number;
    startedAt: Date;
}

export class BiometryRegistry {
    private static instance: BiometryRegistry;
    // Map de turnstileIp -> Dados do aluno aguardando
    private pendingCaptures = new Map<string, PendingBiometry>();

    private constructor() {}

    public static getInstance(): BiometryRegistry {
        if (!BiometryRegistry.instance) {
            BiometryRegistry.instance = new BiometryRegistry();
        }
        return BiometryRegistry.instance;
    }

    public requestCapture(ip: string, membershipId: number, gymId: number) {
        this.pendingCaptures.set(ip, {
            membershipId,
            gymId,
            startedAt: new Date()
        });
        console.log(`[BiometryRegistry] Captura solicitada para o IP ${ip} (Membership: ${membershipId})`);
        
        // Timeout de 1 minuto para limpar a memória se ninguém tocar no sensor
        setTimeout(() => {
            const current = this.pendingCaptures.get(ip);
            if (current && current.membershipId === membershipId) {
                this.pendingCaptures.delete(ip);
                console.log(`[BiometryRegistry] Captura expirada para o IP ${ip}`);
            }
        }, 60000);
    }

    public getPending(ip: string): PendingBiometry | undefined {
        return this.pendingCaptures.get(ip);
    }

    public clear(ip: string) {
        this.pendingCaptures.delete(ip);
    }
}
