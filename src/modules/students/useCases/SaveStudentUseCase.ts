import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";
import { validateCpf } from "../../../shared/utils/validateCpf";

const saveStudentSchema = z.object({
  id: z.number().int(),
  full_name: z.string().min(3),
  cpf: z.string().min(11),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  birth_date: z.string().transform((str) => new Date(str)).optional().nullable(),
});

export class SaveStudentUseCase {
  async execute(data: any) {
    const parsedData = saveStudentSchema.parse(data);

    if (!validateCpf(parsedData.cpf)) {
        throw new AppError("CPF inválido", 400);
    }

    if (parsedData.id === 0) {
      const existing = await prisma.student.findUnique({ where: { cpf: parsedData.cpf } });
      if (existing) {
          throw new AppError(`Este CPF já está cadastrado (ID: ${existing.id})`, 409);
      }

      return await prisma.student.create({
        data: {
          full_name: parsedData.full_name,
          cpf: parsedData.cpf,
          phone: parsedData.phone,
          email: parsedData.email,
          birth_date: parsedData.birth_date,
        },
      });
    } else {
      const existing = await prisma.student.findUnique({ where: { id: parsedData.id } });
      if (!existing) throw new AppError("Student not found", 404);

      return await prisma.student.update({
        where: { id: parsedData.id },
        data: {
          full_name: parsedData.full_name,
          cpf: parsedData.cpf,
          phone: parsedData.phone,
          email: parsedData.email,
          birth_date: parsedData.birth_date,
        },
      });
    }
  }
}
