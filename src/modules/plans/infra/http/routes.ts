import { FastifyInstance } from "fastify";
import { SavePlanUseCase } from "../../useCases/SavePlanUseCase";
import { ListPlansUseCase } from "../../useCases/ListPlansUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { assertGymAccess, resolveListGymId } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function plansRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.post("/plans/save", async (request, reply) => {
    try {
      const body = request.body as { id?: number; gym_id?: number };
      if (body.id === 0 && body.gym_id != null) {
        assertGymAccess(request, body.gym_id);
      } else if (body.id != null && body.id !== 0) {
        const existing = await prisma.plan.findUnique({ where: { id: body.id } });
        if (!existing) {
          return reply.status(404).send({ message: "Plan not found" });
        }
        assertGymAccess(request, existing.gym_id);
      }
      const useCase = new SavePlanUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/plans", async (request, reply) => {
    try {
      const query = request.query as { gym_id?: string; page?: string; pageSize?: string; search?: string };
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const gym_id = resolveListGymId(request, queryGymId);
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;
      const search = query.search?.trim() || undefined;
      const useCase = new ListPlansUseCase();
      const data = await useCase.execute(gym_id, page, pageSize, search);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/plans/disable", async (request, reply) => {
    try {
      const { id } = request.body as { id: number };
      const plan = await prisma.plan.findUnique({ where: { id } });
      if (!plan) {
        return reply.status(404).send({ message: "Plan not found" });
      }
      assertGymAccess(request, plan.gym_id);
      await prisma.plan.update({ where: { id }, data: { disabled_at: new Date() } });
      return reply.status(200).send({ message: "Plan disabled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
