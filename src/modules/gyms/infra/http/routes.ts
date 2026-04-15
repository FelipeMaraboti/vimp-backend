import { FastifyInstance } from "fastify";
import { SaveGymUseCase } from "../../useCases/SaveGymUseCase";
import { ListGymsUseCase } from "../../useCases/ListGymsUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { assertAuthenticated, requireMaster } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function gymsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.post("/gyms/save", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const body = request.body as { id?: number };
      if (body.id === 0) {
        requireMaster(request);
      } else if (u.role === "GYM_ADMIN") {
        if (u.gym_id == null || body.id !== u.gym_id) {
          return reply.status(403).send({ message: "Só é possível editar a própria academia" });
        }
      }
      const useCase = new SaveGymUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/gyms", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const query = request.query as { page?: string; pageSize?: string; search?: string };
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;
      const search = query.search?.trim() || undefined;
      const onlyGymId = u.role === "GYM_ADMIN" ? u.gym_id ?? undefined : undefined;
      if (u.role === "GYM_ADMIN" && onlyGymId == null) {
        return reply.status(403).send({ message: "Administrador sem academia vinculada" });
      }
      const useCase = new ListGymsUseCase();
      const data = await useCase.execute(page, pageSize, search, onlyGymId ?? undefined);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/gyms/disable", async (request, reply) => {
    try {
      requireMaster(request);
      const { id } = request.body as { id: number };
      await prisma.gym.update({ where: { id }, data: { disabled_at: new Date() } });
      return reply.status(200).send({ message: "Gym disabled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
