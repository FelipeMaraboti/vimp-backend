import { prisma } from "../../../shared/infra/database/prisma";

export class ListGymsUseCase {
  /** `onlyGymId`: restringe a uma única academia (gestor de unidade). */
  async execute(page = 1, pageSize = 20, search?: string, onlyGymId?: number) {
    const where = {
      disabled_at: null as null | undefined,
      ...(onlyGymId != null ? { id: onlyGymId } : {}),
      ...(search
        ? { name: { contains: search, mode: "insensitive" as const } }
        : {}),
    };

    const [gyms, total] = await Promise.all([
      prisma.gym.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.gym.count({ where }),
    ]);

    return { data: gyms, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
