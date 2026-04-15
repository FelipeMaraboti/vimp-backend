import { FastifyInstance } from "fastify";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { assertAuthenticated } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";

export async function reportsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  /**
   * GET /reports/summary
   * Retorna métricas consolidadas para a tela de relatórios.
   */
  app.get("/reports/summary", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const G = u.role === "MASTER" ? null : u.gym_id;
      if (u.role === "GYM_ADMIN" && G == null) {
        return reply.status(403).send({ message: "Administrador sem academia vinculada" });
      }

      const now = new Date();
      const membershipBase = {
        status: "ACTIVE" as const,
        disabled_at: null,
        ...(G != null ? { gym_id: G } : {}),
      };

      const studentIdsInGym =
        G == null
          ? null
          : (
              await prisma.studentGymMembership.findMany({
                where: { gym_id: G },
                select: { student_id: true },
                distinct: ["student_id"],
              })
            ).map((r) => r.student_id);

      const [totalStudents, totalGyms, totalPlans, totalMemberships] = await Promise.all([
        prisma.student.count({
          where: {
            disabled_at: null,
            ...(studentIdsInGym
              ? { id: { in: studentIdsInGym.length ? studentIdsInGym : [-1] } }
              : {}),
          },
        }),
        G == null
          ? prisma.gym.count({ where: { disabled_at: null } })
          : prisma.gym.count({ where: { disabled_at: null, id: G } }),
        prisma.plan.count({
          where: { disabled_at: null, ...(G != null ? { gym_id: G } : {}) },
        }),
        prisma.studentGymMembership.count({ where: membershipBase }),
      ]);

      const activeMemberships = await prisma.studentGymMembership.findMany({
        where: membershipBase,
        include: { plan: { select: { price: true } } },
      });
      const estimatedRevenue = activeMemberships.reduce(
        (sum, m) => sum + (m.plan?.price ?? 0),
        0
      );

      const oneWeekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      const expiringThisWeek = await prisma.studentGymMembership.count({
        where: {
          ...membershipBase,
          expires_at: { lte: oneWeekFromNow, gte: now },
        },
      });

      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const recentLogs = await prisma.accessLog.findMany({
        where: {
          created_at: { gte: thirtyDaysAgo },
          ...(G != null ? { gym_id: G } : {}),
        },
        select: { status: true, created_at: true },
        orderBy: { created_at: "asc" },
      });

      const logsByDay: Record<string, { allowed: number; denied: number }> = {};
      recentLogs.forEach((log) => {
        const day = log.created_at.toISOString().substring(0, 10);
        if (!logsByDay[day]) logsByDay[day] = { allowed: 0, denied: 0 };
        if (log.status === "ALLOWED") logsByDay[day].allowed++;
        else logsByDay[day].denied++;
      });
      const dailyAccessChart = Object.entries(logsByDay).map(([date, counts]) => ({
        date,
        name: new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }),
        permitidos: counts.allowed,
        negados: counts.denied,
      }));

      const membershipsByPlan = await prisma.studentGymMembership.groupBy({
        by: ["plan_id"],
        where: membershipBase,
        _count: { id: true },
      });
      const planIds = membershipsByPlan.map((m) => m.plan_id);
      const planNames = await prisma.plan.findMany({
        where: { id: { in: planIds } },
        select: { id: true, name: true },
      });
      const planDistribution = membershipsByPlan.map((m) => ({
        name: planNames.find((p) => p.id === m.plan_id)?.name ?? `Plano #${m.plan_id}`,
        value: m._count.id,
      }));

      const membershipsByGym = await prisma.studentGymMembership.groupBy({
        by: ["gym_id"],
        where: membershipBase,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 5,
      });
      const gymIds = membershipsByGym.map((m) => m.gym_id);
      const gymNames = await prisma.gym.findMany({
        where: { id: { in: gymIds } },
        select: { id: true, name: true },
      });
      const gymActivity = membershipsByGym.map((m) => ({
        name: gymNames.find((g) => g.id === m.gym_id)?.name?.split(" ")[0] ?? `Academia #${m.gym_id}`,
        alunos: m._count.id,
      }));

      const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      const accessesThisMonth = await prisma.accessLog.count({
        where: {
          created_at: { gte: startOfMonth },
          status: "ALLOWED",
          ...(G != null ? { gym_id: G } : {}),
        },
      });

      return reply.status(200).send({
        totalStudents,
        totalGyms,
        totalPlans,
        totalMemberships,
        estimatedRevenue,
        expiringThisWeek,
        accessesThisMonth,
        dailyAccessChart,
        planDistribution,
        gymActivity,
      });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
