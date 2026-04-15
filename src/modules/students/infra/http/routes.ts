import { FastifyInstance } from "fastify";
import { SaveStudentUseCase } from "../../useCases/SaveStudentUseCase";
import { ListStudentsUseCase } from "../../useCases/ListStudentsUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { requireMaster, resolveListGymId } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function studentsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.post("/students/save", async (request, reply) => {
    try {
      const useCase = new SaveStudentUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/students", async (request, reply) => {
    try {
      const query = request.query as { page?: string; pageSize?: string; search?: string; gym_id?: string };
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;
      const search = query.search?.trim() || undefined;
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const scopedGymId = resolveListGymId(request, queryGymId);

      const useCase = new ListStudentsUseCase();
      const data = await useCase.execute(page, pageSize, search, scopedGymId);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/students/disable", async (request, reply) => {
    try {
      requireMaster(request);
      const { id } = request.body as { id: number };
      await prisma.student.update({ where: { id }, data: { disabled_at: new Date() } });
      return reply.status(200).send({ message: "Student disabled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
