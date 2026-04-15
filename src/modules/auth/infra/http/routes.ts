import { FastifyInstance } from "fastify";
import { AuthenticateUserUseCase } from "../../useCases/AuthenticateUserUseCase.js";
import { AppError } from "../../../../shared/errors/AppError.js";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/login", async (request, reply) => {
    try {
      const useCase = new AuthenticateUserUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ message: error.message });
      }
      if (error instanceof z.ZodError) {
        return reply.status(400).send({ message: "Validation error", issues: error.issues });
      }
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/auth/me", { onRequest: [ensureAuthenticated] }, async (request, reply) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: request.user!.id },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          gym_id: true,
          created_at: true,
          disabled_at: true,
          gym: { select: { id: true, name: true } },
        },
      });
      if (!user || user.disabled_at) {
        return reply.status(401).send({ message: "Usuário inválido ou desativado" });
      }
      return reply.status(200).send(user);
    } catch (error: any) {
      if (error instanceof AppError) {
        return reply.status(error.statusCode).send({ message: error.message });
      }
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
