import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";

const saveMembershipSchema = z.object({
  id: z.number().int(),
  student_id: z.number().int(),
  gym_id: z.number().int(),
  plan_id: z.number().int(),
  registration_number: z.string().optional().nullable(),
  access_code: z.string().optional().nullable(),
  start_date: z.string().transform(str => new Date(str)),
  expires_at: z.string().transform(str => new Date(str)),
});

export class SaveMembershipUseCase {
  async execute(data: any) {
    const parsedData = saveMembershipSchema.parse(data);

    const student = await prisma.student.findUnique({ where: { id: parsedData.student_id } });
    if (!student) throw new AppError("Student not found", 404);

    const plan = await prisma.plan.findUnique({ where: { id: parsedData.plan_id } });
    if (!plan) throw new AppError("Plan not found", 404);

    if (parsedData.id === 0) {
      // 1. Gerar Código de Acesso de 5 dígitos único
      let accessCode = "";
      let codeExists = true;
      let attempts = 0;

      while (codeExists && attempts < 10) {
        accessCode = Math.floor(10000 + Math.random() * 90000).toString();
        const existingCode = await prisma.studentGymMembership.findFirst({
            where: { access_code: accessCode, disabled_at: null }
        });
        if (!existingCode) codeExists = false;
        attempts++;
      }

      // 2. Gerar Número de Matrícula Automático (MAT001...)
      const count = await prisma.studentGymMembership.count();
      const registrationNumber = `MAT${(count + 1).toString().padStart(3, '0')}`;

      return await prisma.studentGymMembership.create({
        data: {
          student_id: parsedData.student_id,
          gym_id: parsedData.gym_id,
          plan_id: parsedData.plan_id,
          registration_number: registrationNumber,
          access_code: accessCode,
          start_date: parsedData.start_date,
          expires_at: parsedData.expires_at,
          status: "ACTIVE"
        },
      });
    } else {
      const existing = await prisma.studentGymMembership.findUnique({ where: { id: parsedData.id } });
      if (!existing) throw new AppError("Membership not found", 404);

      return await prisma.studentGymMembership.update({
        where: { id: parsedData.id },
        data: {
          student_id: parsedData.student_id,
          gym_id: parsedData.gym_id,
          plan_id: parsedData.plan_id,
          start_date: parsedData.start_date,
          expires_at: parsedData.expires_at,
        },
      });
    }
  }
}

