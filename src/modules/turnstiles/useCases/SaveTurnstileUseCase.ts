import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";

const saveTurnstileSchema = z.object({
  id: z.number().int(),
  gym_id: z.number().int(),
  name: z.string().min(2),
  identifier: z.string().optional().nullable(),
  serial_number: z.string().optional().nullable(),
  local_description: z.string().optional().nullable(),
});

export class SaveTurnstileUseCase {
  async execute(data: any) {
    const parsedData = saveTurnstileSchema.parse(data);

    if (parsedData.id === 0) {
        // Gerar Identificador Automático (CAT001...)
        const count = await prisma.turnstile.count();
        const identifier = `CAT${(count + 1).toString().padStart(3, '0')}`;

        const existing = await prisma.turnstile.findUnique({ where: { identifier }});
        if (existing) throw new AppError(`Identificador ${identifier} já está em uso`, 409);

        return await prisma.turnstile.create({
            data: {
                gym_id: parsedData.gym_id,
                name: parsedData.name,
                identifier: identifier,
                serial_number: parsedData.serial_number,
                local_description: parsedData.local_description
            }
        });
    } else {
        const existing = await prisma.turnstile.findUnique({ where: { id: parsedData.id }});
        if (!existing) throw new AppError("Turnstile not found", 404);

        return await prisma.turnstile.update({
            where: { id: parsedData.id },
            data: {
                gym_id: parsedData.gym_id,
                name: parsedData.name,
                identifier: parsedData.identifier ?? existing.identifier,
                serial_number: parsedData.serial_number,
                local_description: parsedData.local_description
            }
        });
    }
  }
}
