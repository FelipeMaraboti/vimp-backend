import { prisma } from "../../../shared/infra/database/prisma";

export class ListStudentsUseCase {
  /** Se `gymId` for informado, retorna apenas alunos com vínculo nessa academia. */
  async execute(page = 1, pageSize = 20, search?: string, gymId?: number) {
    let studentIdFilter: { in: number[] } | undefined;
    if (gymId != null) {
      const links = await prisma.studentGymMembership.findMany({
        where: { gym_id: gymId },
        select: { student_id: true },
        distinct: ["student_id"],
      });
      const ids = links.map((l) => l.student_id);
      studentIdFilter = { in: ids.length ? ids : [-1] };
    }

    const where = {
      disabled_at: null as null | undefined,
      ...(studentIdFilter ? { id: studentIdFilter } : {}),
      ...(search
        ? {
            OR: [
              { full_name: { contains: search, mode: "insensitive" as const } },
              { cpf: { contains: search } },
            ],
          }
        : {}),
    };

    const [students, total] = await Promise.all([
      prisma.student.findMany({
        where,
        orderBy: { full_name: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.student.count({ where }),
    ]);

    return { data: students, total, page, pageSize, totalPages: Math.ceil(total / pageSize) };
  }
}
