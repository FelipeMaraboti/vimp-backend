import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";

const savePlanSchema = z.object({
  id: z.number().int(),
  gym_id: z.number().int(),
  name: z.string().min(2),
  description: z.string().optional().nullable(),
  price: z.number().nonnegative(),
  duration_days: z.number().int().positive(),
  daily_access_limit: z.number().int().nonnegative().default(1),
});

export class SavePlanUseCase {
  async execute(data: z.infer<typeof savePlanSchema>) {
    const parsedData = savePlanSchema.parse(data);

    const gymExists = await prisma.gym.findUnique({ where: { id: parsedData.gym_id } });
    if (!gymExists) throw new AppError("Gym not found", 404);

    if (parsedData.id === 0) {
      const plan = await prisma.plan.create({
        data: {
          gym_id: parsedData.gym_id,
          name: parsedData.name,
          description: parsedData.description,
          price: parsedData.price,
          duration_days: parsedData.duration_days,
          daily_access_limit: parsedData.daily_access_limit,
        },
      });
      return plan;
    } else {
      const existing = await prisma.plan.findUnique({ where: { id: parsedData.id } });
      if (!existing) throw new AppError("Plan not found", 404);

      const plan = await prisma.plan.update({
        where: { id: parsedData.id },
        data: {
          name: parsedData.name,
          description: parsedData.description,
          price: parsedData.price,
          duration_days: parsedData.duration_days,
          daily_access_limit: parsedData.daily_access_limit,
        },
      });
      return plan;
    }
  }
}
