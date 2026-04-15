import { prisma } from "../../../shared/infra/database/prisma";

export class ListTurnstilesUseCase {
  async execute(gym_id?: number, page = 1, pageSize = 20) {
    const where = {
      disabled_at: null as null | undefined,
      ...(gym_id ? { gym_id } : {}),
    };

    const [turnstiles, total] = await Promise.all([
      prisma.turnstile.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.turnstile.count({ where }),
    ]);

    return { data: turnstiles, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
