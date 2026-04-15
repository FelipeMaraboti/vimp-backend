import { prisma } from "../../../shared/infra/database/prisma";
import { ConnectionRegistry } from "../../access-control/infra/drivers/ConnectionRegistry";

export class ListActiveConnectionsUseCase {
    async execute() {
        const registry = ConnectionRegistry.getInstance();
        const activeIdentifiers = registry.list(); // IDs técnicos como 'TOLETUS_127.0.0.1'

        // Busca todos os identificadores que já estão cadastrados no banco
        const registeredTurnstiles = await prisma.turnstile.findMany({
            where: { identifier: { in: activeIdentifiers } },
            select: { identifier: true }
        });

        const registeredIds = registeredTurnstiles.map(t => t.identifier);

        // Retorna apenas os que estão conectados mas não cadastrados
        const unmapped = activeIdentifiers.filter(id => !registeredIds.includes(id));

        return unmapped.map(id => ({
            identifier: id,
            type: id.startsWith('TOLETUS') ? 'Toletus LiteNet2' : 'Genérica',
            ip: id.split('_')[1] || id
        }));
    }
}
