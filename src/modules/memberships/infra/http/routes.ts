import { FastifyInstance } from "fastify";
import { SaveMembershipUseCase } from "../../useCases/SaveMembershipUseCase";
import { ListMembershipsUseCase } from "../../useCases/ListMembershipsUseCase";
import { AppError } from "../../../../shared/errors/AppError";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import {
  assertAuthenticated,
  assertGymAccess,
  requireMaster,
  resolveListGymId,
} from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";
import z from "zod";

export async function membershipsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  app.post("/memberships/save", async (request, reply) => {
    try {
      const body = request.body as { id?: number; gym_id?: number };
      if (body.gym_id == null) {
        return reply.status(400).send({ message: "gym_id obrigatório" });
      }
      if (body.id === 0) {
        assertGymAccess(request, body.gym_id);
      } else if (body.id != null) {
        const existing = await prisma.studentGymMembership.findUnique({ where: { id: body.id } });
        if (!existing) {
          return reply.status(404).send({ message: "Membership not found" });
        }
        assertGymAccess(request, existing.gym_id);
        if (existing.gym_id !== body.gym_id) {
          requireMaster(request);
        }
      }
      const useCase = new SaveMembershipUseCase();
      const result = await useCase.execute(request.body as any);
      return reply.status(200).send(result);
    } catch (error: any) {
      if (error instanceof AppError) return reply.status(error.statusCode).send({ message: error.message });
      if (error instanceof z.ZodError) return reply.status(400).send({ message: "Validation error", issues: error.issues });
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.get("/memberships", async (request, reply) => {
    try {
      const query = request.query as { gym_id?: string; student_id?: string; page?: string; pageSize?: string };
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const gym_id = resolveListGymId(request, queryGymId);
      const u = assertAuthenticated(request);
      const student_id = query.student_id ? parseInt(query.student_id, 10) : undefined;
      if (u.role === "GYM_ADMIN" && student_id != null) {
        const ok = await prisma.studentGymMembership.findFirst({
          where: { student_id, gym_id: u.gym_id! },
        });
        if (!ok) {
          return reply.status(403).send({ message: "Aluno sem vínculo com esta academia" });
        }
      }
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 20;

      const useCase = new ListMembershipsUseCase();
      const data = await useCase.execute(gym_id, student_id, page, pageSize);
      return reply.status(200).send(data);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/memberships/:id/capture-biometry", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const membershipId = parseInt(id, 10);
      
      const membership = await prisma.studentGymMembership.findUnique({
        where: { id: membershipId },
        include: { student: true }
      });

      if (!membership) return reply.status(404).send({ message: "Matrícula não encontrada" });

      assertGymAccess(request, membership.gym_id);

      // Busca a catraca ativa desta academia para saber o IP
      const turnstile = await prisma.turnstile.findFirst({
        where: { gym_id: membership.gym_id, disabled_at: null }
      });

      if (!turnstile) return reply.status(400).send({ message: "Nenhuma catraca ativa encontrada para esta unidade" });

      const { BiometryRegistry } = await import("../../../access-control/infra/drivers/BiometryRegistry.js");
      const { WebsocketRegistry } = await import("../../../../shared/infra/http/WebsocketRegistry.js");
      
      // Se o identifier for um IP (TOLETUS_127.0.0.1), extraímos o IP
      const ip = turnstile.identifier.startsWith('TOLETUS_') 
        ? turnstile.identifier.replace('TOLETUS_', '') 
        : '127.0.0.1'; // Fallback para localhost em testes

      BiometryRegistry.getInstance().requestCapture(ip, membershipId, membership.gym_id);
      
      WebsocketRegistry.getInstance().broadcast('biometry_started', {
        membershipId,
        studentName: membership.student.full_name,
        turnstileName: turnstile.name
      });

      return reply.status(200).send({ message: "Captura iniciada. Aguardando toque no sensor." });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });


  app.delete("/memberships/biometry/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const biometryId = parseInt(id, 10);

      const biometry = await prisma.studentBiometry.findUnique({
        where: { id: biometryId },
        include: { membership: true }
      });

      if (!biometry) return reply.status(404).send({ message: "Digital não encontrada" });

      assertGymAccess(request, biometry.membership.gym_id);

      await prisma.studentBiometry.delete({
        where: { id: biometryId }
      });

      return reply.status(200).send({ message: "Digital removida com sucesso" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  app.post("/memberships/disable", async (request, reply) => {
    try {
      const { id } = request.body as { id: number };
      const row = await prisma.studentGymMembership.findUnique({ where: { id } });
      if (!row) {
        return reply.status(404).send({ message: "Membership not found" });
      }
      assertGymAccess(request, row.gym_id);
      await prisma.studentGymMembership.update({ where: { id }, data: { disabled_at: new Date(), status: "INACTIVE" } });
      return reply.status(200).send({ message: "Membership cancelled" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
