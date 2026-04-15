import net from 'net';
import * as readline from 'node:readline/promises';

/**
 * Emulador Toletus LiteNet2 - Versão CLI Interativa Refatorada
 */

const HOST = 'localhost';
const PORT = 7878;

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

const client = new net.Socket();

function clearScreen() {
    process.stdout.write('\x1Bc');
}

function showHeader() {
    console.log('==========================================');
    console.log('   OCEANIC-FLOW: EMULADOR TOLETUS CLI     ');
    console.log('==========================================');
}

let waitingForResponse = false;
let resolveResponse: ((val: void) => void) | null = null;

async function start() {
    client.connect(PORT, HOST, () => {
        clearScreen();
        showHeader();
        console.log('✅ Status: CONECTADO AO SERVIDOR');
        runLoop();
    });

    client.on('data', (data) => {
        const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
        
        if (buffer.length === 20 && buffer[0] === 0x53) {
            const cmd = buffer.readUInt16LE(1);
            const text = buffer.subarray(3, 19).toString('ascii').trim();
            
            console.log('\n------------------------------------------');
            if (cmd === 0x0001 || cmd === 0x0002 || cmd === 0x0006) {
                console.log('🟢 [SUCESSO] ACESSO LIBERADO!');
                console.log(`📝 Mensagem: ${text}`);
            } else {
                console.log('🔴 [NEGADO] ACESSO RECUSADO PELO SISTEMA');
                console.log(`📝 Código de Resposta: 0x${cmd.toString(16)}`);
            }
            console.log('------------------------------------------');
            
            waitingForResponse = false;
            if (resolveResponse) {
                resolveResponse();
                resolveResponse = null;
            }
        }
    });

    client.on('error', (err) => {
        console.error('\n❌ Erro de conexão:', err.message);
        process.exit(1);
    });

    client.on('close', () => {
        console.log('\n❌ Conexão encerrada pelo servidor.');
        process.exit(0);
    });
}

async function runLoop() {
    while (true) {
        console.log('\n[ MENU PRINCIPAL ]');
        console.log('1. Enviar Código de Acesso (Senha/MAT)');
        console.log('2. Enviar Ping (Keep Alive)');
        console.log('3. Simular Toque Biométrico (Porta 7879)');
        console.log('4. Sair');
        
        const choice = await rl.question('\nEscolha uma opção: ');

        switch (choice) {
            case '1':
                await handleAccessSubmission();
                break;
            case '2':
                await sendPing();
                break;
            case '3':
                await simulateBiometry();
                break;
            case '4':
                console.log('Encerrando...');
                client.destroy();
                rl.close();
                process.exit(0);
                return;
            default:
                console.log('❌ Opção inválida.');
                await sleep(1000);
        }
        
        clearScreen();
        showHeader();
    }
}

async function handleAccessSubmission() {
    const code = await rl.question('\nDigite o Código de Acesso (ex: 86904): ');
    
    if (!code || code.length < 1) {
        console.log('❌ Código inválido.');
        await sleep(1000);
        return;
    }

    const packet = Buffer.alloc(20);
    packet.writeUInt8(0x53, 0); 
    packet.writeUInt16LE(0x0303, 1); 
    packet.write(code.padEnd(16, ' '), 3, 16, 'ascii');
    packet.writeUInt8(0xc3, 19);

    console.log(`\n📤 Enviando evento de acesso para o código: ${code}...`);
    
    waitingForResponse = true;
    const responsePromise = new Promise<void>((resolve) => {
        resolveResponse = resolve;
    });

    client.write(packet);

    // Espera a resposta do servidor com um timeout de 5 segundos
    await Promise.race([
        responsePromise,
        sleep(5000).then(() => {
            if (waitingForResponse) {
                console.log('\n⚠️  Aguardando resposta (Timeout: 5s)...');
                waitingForResponse = false;
            }
        })
    ]);

    await rl.question('\nPressione [ENTER] para continuar...');
}

async function sendPing() {
    const packet = Buffer.alloc(20);
    packet.writeUInt8(0x53, 0); 
    packet.writeUInt16LE(0x0100, 1); 
    // O espaço já fica preenchido com zeros pelo Buffer.alloc(20)
    packet.writeUInt8(0xc3, 19);

    console.log('\n📤 Enviando PING...');
    client.write(packet);
    
    await sleep(500);
    console.log('✅ PING enviado com sucesso.');
    await sleep(1000);
}

async function simulateBiometry() {
    console.log('\n[BIO] Conectando ao servidor de biometria (7879)...');
    
    return new Promise<void>((resolve) => {
        const bioClient = net.createConnection({ port: 7879, host: '127.0.0.1' }, () => {
            console.log('[BIO] Conectado! Enviando template biomtrico...');
            // Simulando um buffer de template biomtrico de 400 bytes
            const mockTemplate = Buffer.alloc(400, 0xAF); 
            bioClient.write(mockTemplate);
            console.log('[BIO] Digital enviada com sucesso.');
            
            setTimeout(() => {
                bioClient.destroy();
                resolve();
            }, 500);
        });

        bioClient.on('error', (err) => {
            console.error('[BIO] Erro ao conectar:', err.message);
            resolve();
        });
    });
}

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

// Iniciar
start();
