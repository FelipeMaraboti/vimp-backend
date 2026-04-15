import { ConnectionRegistry } from "../infra/drivers/ConnectionRegistry";
import { AppError } from "../../../shared/errors/AppError";

export class RequestBiometryCaptureUseCase {
    async execute(turnstileId: string, studentId: number) {
        const registry = ConnectionRegistry.getInstance();
        const connection = registry.get(turnstileId);

        if (!connection) {
            throw new AppError("Catraca não está conectada ao servidor ou está offline.", 404);
        }

        if (connection.driver.name !== 'TOLETUS_LITENET2') {
            throw new AppError("Esta catraca não suporta comando de captura remota via LiteNet2.", 400);
        }

        // Para Toletus, o comando de registro de biometria 
        // Normalmente envolve avisar ao leitor na porta 7879 ou 
        // mandar um comando 0x02XX na 7878.
        
        // Simulação de comando de registro (Exemplo 0x0201 - Iniciar Cadastro)
        const buffer = Buffer.alloc(20);
        buffer.writeUInt8(0x53, 0); 
        buffer.writeUInt16LE(0x0201, 1); // Comando hipotético de "Iniciar Cadastro"
        buffer.write(String(studentId).padEnd(16, ' '), 3, 16, 'ascii');
        buffer.writeUInt8(0xC3, 19);

        connection.socket.write(buffer);
        
        return { message: "Comando de captura enviado para a catraca." };
    }
}
