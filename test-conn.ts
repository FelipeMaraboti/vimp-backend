import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  try {
    console.log("Tentando conectar ao banco de dados Supabase...");
    await prisma.$connect();
    console.log("✅ Conexão bem-sucedida! Prisma comunicou com o Supabase!");
    
    // Testa se consegue ler alguma tabela básica (pode dar erro de tabela n/a existe, mas é ok, prova que chegou no schema)
    try {
        await prisma.user.count();
    } catch (e: any) {
        if (e.code === 'P2021') {
           console.log("Nota: O banco existe e respondeu, mas as tabelas ainda não foram criadas (rodar prisma migrate ou db push).");
        } else {
           throw e;
        }
    }
  } catch (error) {
    console.error("❌ Falha na conexão:");
    console.error(error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
