import { FastifyInstance } from "fastify";
import { SaveUserUseCase } from "../../useCases/SaveUserUseCase";
import { ListUsersUseCase } from "../../useCases/ListUsersUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import { assertAuthenticated, requireMaster, resolveListGymId } from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function usersRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.post("/users/save", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const body = request.body as { id?: number; role?: string; gym_id?: number | null };

      if (body.role === "MASTER") {
        requireMaster(request);
      }

      if (u.role === "GYM_ADMIN") {
        if (u.gym_id == null) {
          return reply.status(403).send({ message: "Administrador sem academia vinculada" });
        }
        if (body.role === "MASTER") {
          return reply.status(403).send({ message: "Sem permissão para usuários master" });
        }
        if (body.id === 0) {
          if (body.gym_id !== u.gym_id) {
            return reply.status(403).send({ message: "Usuário deve pertencer à sua academia" });
          }
        } else if (body.id != null) {
          const target = await prisma.user.findUnique({ where: { id: body.id } });
          if (!target) {
            return reply.status(404).send({ message: "User not found" });
          }
          if (target.role === "MASTER") {
            return reply.status(403).send({ message: "Sem permissão para alterar master" });
          }
          if (target.gym_id !== u.gym_id) {
            return reply.status(403).send({ message: "Sem permissão para este usuário" });
          }
          if (body.gym_id != null && body.gym_id !== u.gym_id) {
            return reply.status(403).send({ message: "Não é possível mover usuário para outra academia" });
          }
        }
      }

      const useCase = new SaveUserUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/users", async (request, reply) => {
    try {
      const query = request.query as { page?: string; pageSize?: string; search?: string; gym_id?: string };
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;
      const search = query.search?.trim() || undefined;
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const gymId = resolveListGymId(request, queryGymId);
      const useCase = new ListUsersUseCase();
      const data = await useCase.execute(page, pageSize, search, gymId);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/users/disable", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const { id } = request.body as { id: number };
      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) {
        return reply.status(404).send({ message: "User not found" });
      }
      if (user.role === "MASTER") {
        return reply.status(403).send({ message: "Cannot disable a MASTER user" });
      }
      if (u.role === "GYM_ADMIN") {
        if (u.gym_id == null || user.gym_id !== u.gym_id) {
          return reply.status(403).send({ message: "Sem permissão para desativar este usuário" });
        }
      }
      await prisma.user.update({ where: { id }, data: { disabled_at: new Date() } });
      return reply.status(200).send({ message: "User disabled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/users/change-password", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      const { id, current_password, new_password } = request.body as {
        id: number;
        current_password: string;
        new_password: string;
      };
      if (!new_password || new_password.length < 6) {
        return reply.status(400).send({ message: "New password must be at least 6 characters" });
      }
      if (u.role !== "MASTER" && id !== u.id) {
        return reply.status(403).send({ message: "Só é possível alterar a própria senha" });
      }
      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) return reply.status(404).send({ message: "User not found" });

      const bcrypt = await import("bcryptjs");
      const isValid = await bcrypt.compare(current_password, user.password_hash);
      if (!isValid) return reply.status(401).send({ message: "Senha atual incorreta" });

      const password_hash = await bcrypt.hash(new_password, 8);
      await prisma.user.update({ where: { id }, data: { password_hash } });
      return reply.status(200).send({ message: "Senha atualizada com sucesso" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
