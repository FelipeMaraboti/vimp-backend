import { prisma } from "../../../shared/infra/database/prisma";

export class ListUsersUseCase {
  async execute(page = 1, pageSize = 20, search?: string, gymId?: number) {
    const where = {
      disabled_at: null as null | undefined,
      ...(gymId != null ? { gym_id: gymId } : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true, name: true, email: true, role: true,
          gym_id: true, disabled_at: true, created_at: true,
        },
        orderBy: { name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.user.count({ where }),
    ]);

    return { data: users, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
