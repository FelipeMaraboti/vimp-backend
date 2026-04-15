import { prisma } from "../../../shared/infra/database/prisma";

export class ListMembershipsUseCase {
  async execute(gym_id?: number, student_id?: number, page = 1, pageSize = 20) {
    const where = {
      disabled_at: null as null | undefined,
      ...(gym_id ? { gym_id } : {}),
      ...(student_id ? { student_id } : {}),
    };

    const [memberships, total] = await Promise.all([
      prisma.studentGymMembership.findMany({
        where,
        include: {
          student: { select: { full_name: true, cpf: true } },
          plan: { select: { name: true, price: true } },
          biometries: true,
        },
        orderBy: { created_at: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.studentGymMembership.count({ where }),
    ]);

    return { data: memberships, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
