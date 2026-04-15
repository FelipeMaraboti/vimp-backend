import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import { z } from "zod";

const saveGymSchema = z.object({
  id: z.number().int(),
  name: z.string().min(3),
  cnpj: z.string().min(14),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().optional().nullable(),
});

export class SaveGymUseCase {
  async execute(data: z.infer<typeof saveGymSchema>) {
    const parsedData = saveGymSchema.parse(data);

    if (parsedData.id === 0) {
      // Check if CNPJ already exists
      const existingGym = await prisma.gym.findUnique({
        where: { cnpj: parsedData.cnpj },
      });

      if (existingGym) {
        throw new AppError("A gym with this CNPJ already exists", 409);
      }

      // Create new gym
      const gym = await prisma.gym.create({
        data: {
          name: parsedData.name,
          cnpj: parsedData.cnpj,
          phone: parsedData.phone,
          email: parsedData.email,
          address: parsedData.address,
        },
      });

      return gym;
    } else {
      // Update existing gym
      const existingGym = await prisma.gym.findUnique({
        where: { id: parsedData.id },
      });

      if (!existingGym) {
        throw new AppError("Gym not found", 404);
      }

      const gym = await prisma.gym.update({
        where: { id: parsedData.id },
        data: {
          name: parsedData.name,
          cnpj: parsedData.cnpj,
          phone: parsedData.phone,
          email: parsedData.email,
          address: parsedData.address,
        },
      });

      return gym;
    }
  }
}
