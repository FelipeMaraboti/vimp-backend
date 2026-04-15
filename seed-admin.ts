import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const existingMaster = await prisma.user.findUnique({ where: { email: "adm@uorak.com" } });
  
  if (!existingMaster) {
    const hashedPassword = await bcrypt.hash("abc12345", 8);
    const user = await prisma.user.create({
      data: {
        name: "Administrador Master",
        email: "adm@uorak.com",
        password_hash: hashedPassword,
        role: "MASTER"
      }
    });
    console.log("✅ Usuário Master criado com sucesso!");
    console.log("Email: adm@uorak.com");
    console.log("Senha: abc12345");
  } else {
    console.log("👍 Usuário Master já existe na base.");
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
