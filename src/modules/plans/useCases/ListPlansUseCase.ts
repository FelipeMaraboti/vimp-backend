import { prisma } from "../../../shared/infra/database/prisma";

export class ListPlansUseCase {
  async execute(gym_id?: number, page = 1, pageSize = 20, search?: string) {
    const where = {
      disabled_at: null as null | undefined,
      ...(gym_id ? { gym_id } : {}),
      ...(search
        ? { name: { contains: search, mode: "insensitive" as const } }
        : {}),
    };

    const [plans, total] = await Promise.all([
      prisma.plan.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.plan.count({ where }),
    ]);

    return { data: plans, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
