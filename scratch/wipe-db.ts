import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function wipe() {
  console.log("🧹 Iniciando limpeza do banco de dados...");

  // Ordem reversa de dependência
  await prisma.notification.deleteMany();
  await prisma.accessLog.deleteMany();
  await prisma.turnstileSetting.deleteMany();
  await prisma.turnstile.deleteMany();
  await prisma.studentGymMembership.deleteMany();
  await prisma.plan.deleteMany();
  await prisma.student.deleteMany();
  
  // Deletar usuários que não sejam o MASTER
  await prisma.user.deleteMany({
    where: {
      role: { not: "MASTER" }
    }
  });

  // Deletar academias
  await prisma.gym.deleteMany();

  console.log("✨ Banco de dados limpo com sucesso! (MASTER preservado)");
}

wipe()
  .catch(e => {
    console.error("❌ Erro ao limpar banco:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
