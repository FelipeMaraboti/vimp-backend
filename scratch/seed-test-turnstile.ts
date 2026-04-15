import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function seedTest() {
  // 1. Criar uma Catraca com o ID esperado pelo Driver (TOLETUS_127.0.0.1)
  const gym = await prisma.gym.findFirst() || await prisma.gym.create({
    data: { name: "Academia do Teste", cnpj: "12345678000199" }
  });

  await prisma.turnstile.upsert({
    where: { identifier: "TOLETUS_::ffff:127.0.0.1" },
    update: {},
    create: {
      gym_id: gym.id,
      name: "Entrada Toletus",
      identifier: "TOLETUS_::ffff:127.0.0.1"
    }
  });

  // Também criar para 127.0.0.1 simples (depende de como o Node reporta)
  await prisma.turnstile.upsert({
    where: { identifier: "TOLETUS_127.0.0.1" },
    update: {},
    create: {
      gym_id: gym.id,
      name: "Entrada Toletus Local",
      identifier: "TOLETUS_127.0.0.1"
    }
  });

  console.log("✅ Catracas de teste registradas!");
}

seedTest().finally(() => prisma.$disconnect());
