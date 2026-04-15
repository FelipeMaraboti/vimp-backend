import { FastifyInstance } from "fastify";
import { SaveTurnstileUseCase } from "../../useCases/SaveTurnstileUseCase";
import { ListTurnstilesUseCase } from "../../useCases/ListTurnstilesUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { assertGymAccess, requireMaster, resolveListGymId } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

import { ListActiveConnectionsUseCase } from "../../useCases/ListActiveConnectionsUseCase";

export async function turnstilesRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.get("/turnstiles/active-connections", async (request, reply) => {
    try {
      const useCase = new ListActiveConnectionsUseCase();
      const connections = await useCase.execute();
      return reply.status(200).send(connections);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/turnstiles/save", async (request, reply) => {
    try {
      const body = request.body as { id?: number; gym_id?: number };
      if (body.gym_id == null) {
        return reply.status(400).send({ message: "gym_id obrigatório" });
      }
      if (body.id === 0) {
        assertGymAccess(request, body.gym_id);
      } else if (body.id != null) {
        const existing = await prisma.turnstile.findUnique({ where: { id: body.id } });
        if (!existing) {
          return reply.status(404).send({ message: "Turnstile not found" });
        }
        assertGymAccess(request, existing.gym_id);
        if (existing.gym_id !== body.gym_id) {
          requireMaster(request);
        }
      }
      const useCase = new SaveTurnstileUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/turnstiles", async (request, reply) => {
    try {
      const query = request.query as { gym_id?: string; page?: string; pageSize?: string };
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const gym_id = resolveListGymId(request, queryGymId);
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;
      const useCase = new ListTurnstilesUseCase();
      const data = await useCase.execute(gym_id, page, pageSize);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/turnstiles/disable", async (request, reply) => {
    try {
      const { id } = request.body as { id: number };
      const row = await prisma.turnstile.findUnique({ where: { id } });
      if (!row) {
        return reply.status(404).send({ message: "Turnstile not found" });
      }
      assertGymAccess(request, row.gym_id);
      await prisma.turnstile.update({ where: { id }, data: { disabled_at: new Date() } });
      return reply.status(200).send({ message: "Turnstile disabled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
