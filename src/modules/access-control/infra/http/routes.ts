import { FastifyInstance } from "fastify";
import { prisma } from "../../../../shared/infra/database/prisma";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { resolveListGymId } from "../../../../shared/infra/http/gymScope";

export async function accessLogsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.get("/access-logs", async (request, reply) => {
    try {
      const queryParams = request.query as {
        gym_id?: string;
        student_id?: string;
        status?: string;
        page?: string;
        pageSize?: string;
      };

      const queryGymId = queryParams.gym_id ? parseInt(queryParams.gym_id, 10) : undefined;
      const gym_id = resolveListGymId(request, queryGymId);
      const student_id = queryParams.student_id ? parseInt(queryParams.student_id, 10) : undefined;
      const status = queryParams.status as any; // Cast temporário ou importar AccessStatus
      const page = queryParams.page ? parseInt(queryParams.page, 10) : 1;
      const pageSize = queryParams.pageSize ? parseInt(queryParams.pageSize, 10) : 50;

      const where = {
        ...(gym_id ? { gym_id } : {}),
        ...(student_id ? { student_id } : {}),
        ...(status ? { status } : {}),
      };

      const [logs, total] = await Promise.all([
        prisma.accessLog.findMany({
          where,
          include: {
            student: { select: { full_name: true, cpf: true } },
            gym: { select: { name: true } },
          },
          orderBy: { created_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.accessLog.count({ where }),
      ]);

      return reply.status(200).send({
        data: logs,
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/access-control/biometry/register", async (request, reply) => {
    try {
      const { turnstile_id, student_id } = request.body as { turnstile_id: string; student_id: number };
      
      const { RequestBiometryCaptureUseCase } = await import("../../useCases/RequestBiometryCaptureUseCase");
      const useCase = new RequestBiometryCaptureUseCase();
      const result = await useCase.execute(turnstile_id, student_id);

      return reply.status(200).send(result);
    } catch (error: any) {
      const { AppError } = await import("../../../../shared/errors/AppError");
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ message: error.message });
      }
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
