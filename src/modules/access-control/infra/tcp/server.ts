import net from 'net';
import { ValidateAccessUseCase } from '../../useCases/ValidateAccessUseCase.js';
import { prisma } from "../../../../shared/infra/database/prisma.js";
import { ConnectionRegistry } from '../drivers/ConnectionRegistry.js';
import { ToletusDriver } from '../drivers/ToletusDriver.js';
import { GenericDriver } from '../drivers/GenericDriver.js';
import { TurnstileDriver } from '../drivers/TurnstileDriver.js';

const registry = ConnectionRegistry.getInstance();

export function startTCPServer() {
    // Portas configuradas
    const GENERIC_PORT = process.env.TCP_PORT ? Number(process.env.TCP_PORT) : 9000;
    const TOLETUS_PORT = process.env.TCP_TOLETUS_PORT ? Number(process.env.TCP_TOLETUS_PORT) : 7878;
    const TOLETUS_BIO_PORT = process.env.TCP_BIO_PORT ? Number(process.env.TCP_BIO_PORT) : 7879;

    // Servidor Genérico (Porta 9000)
    createProtocolServer(GENERIC_PORT, new GenericDriver());

    // Servidor Toletus Hub (Porta 7878)
    createProtocolServer(TOLETUS_PORT, new ToletusDriver());

    // Servidor Toletus Biometria (Porta 7879) - Lógica específica futuramente
    startBiometryServer(TOLETUS_BIO_PORT);
}

function createProtocolServer(port: number, driver: TurnstileDriver) {
    const server = net.createServer((socket) => {
        console.log(`[TCP] Conexão iniciada (${driver.name}): ${socket.remoteAddress}`);

        socket.on('data', async (data) => {
            const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
            const events = driver.parse(buffer, socket);

            for (const event of events) {
                if (event.type === 'PING') {
                    registry.register(event.identifier, socket, driver);
                    continue;
                }

                if (event.type === 'PASSWORD' || event.type === 'BIOMETRY_VALID') {
                    // Se for Toletus, precisamos garantir que está registrado no Map de sockets
                    registry.register(event.identifier, socket, driver);
                    
                    try {
                        const validateUseCase = new ValidateAccessUseCase();
                        const result = await validateUseCase.execute(event.identifier, event.payload || "");

                        const wsRegistry = (await import('../../../../shared/infra/http/WebsocketRegistry')).WebsocketRegistry.getInstance();

                        if (result.allowed) {
                            console.log(`[TCP] Acesso LIBERADO para ${event.payload} na catraca ${event.identifier}`);
                            const cmd = driver.buildReleaseCommand('ENTRY');
                            socket.write(cmd);

                            wsRegistry.broadcast('access_granted', {
                                identifier: event.identifier,
                                student: result.studentName || event.payload,
                                timestamp: new Date()
                            });
                        } else {
                            console.log(`[TCP] Acesso NEGADO para ${event.payload}: ${result.message}`);
                            wsRegistry.broadcast('access_denied', {
                                identifier: event.identifier,
                                student: event.payload,
                                reason: result.message
                            });
                        }
                    } catch (error) {

                        console.error("[TCP] Erro na validação:", error);
                    }
                }
            }
        });

        socket.on('end', () => registry.unregister(socket));
        socket.on('error', (err) => {
            console.error(`[TCP Error] ${socket.remoteAddress}:`, err.message);
            registry.unregister(socket);
        });
    });

    server.listen(port, '0.0.0.0', () => {
        console.log(`🚀 ${driver.name} Server running on port ${port}`);
    });
}

function startBiometryServer(port: number) {
    const server = net.createServer((socket) => {
        const rawIp = socket.remoteAddress?.replace(/^.*:/, '') || '0.0.0.0';
        console.log(`[TCP BIO] Módulo biométrico conectado: ${rawIp}`);
        
        socket.on('data', async (data) => {
            const bioRegistry = (await import('../drivers/BiometryRegistry')).BiometryRegistry.getInstance();
            const wsRegistry = (await import('../../../../shared/infra/http/WebsocketRegistry')).WebsocketRegistry.getInstance();
            
            const pending = bioRegistry.getPending(rawIp);
            
            if (!pending) {
                console.log(`[TCP BIO] Digital ignorada (sem captura pendente para o IP ${rawIp})`);
                return;
            }

            try {
                // Toletus envia o template binário diretamente
                const template = data.toString('base64');
                
                await prisma.studentBiometry.create({
                    data: {
                        membership_id: pending.membershipId,
                        template: template,
                        finger_name: `Digital #${Math.floor(Date.now() / 1000)}` // Nome temporário baseado no timestamp
                    }
                });

                console.log(`[TCP BIO] Digital SALVA na galeria para Membership ID ${pending.membershipId}`);
                
                wsRegistry.broadcast('biometry_captured', {
                    membershipId: pending.membershipId,
                    status: 'SUCCESS'
                });

                bioRegistry.clear(rawIp);
                
                // Opcional: Enviar comando de OK para a catraca se necessário
            } catch (error) {
                console.error(`[TCP BIO] Erro ao salvar digital:`, error);
                wsRegistry.broadcast('biometry_captured', {
                    membershipId: pending.membershipId,
                    status: 'ERROR',
                    message: 'Falha ao salvar no banco.'
                });
            }
        });

        socket.on('error', (err) => {
            console.error(`[TCP BIO] Erro no socket ${rawIp}:`, err.message);
        });
    });

    server.listen(port, '0.0.0.0', () => {
        console.log(`🚀 Toletus Biometry Server running on port ${port}`);
    });
}

