import { FastifyInstance } from "fastify";
import { ensureAuthenticated } from "../../../../shared/infra/http/middlewares/ensureAuthenticated";
import {
  assertAuthenticated,
  assertNotificationReadable,
  requireMaster,
  resolveListGymId,
} from "../../../../shared/infra/http/gymScope";
import { prisma } from "../../../../shared/infra/database/prisma";

export async function notificationsRoutes(app: FastifyInstance) {
  app.addHook("onRequest", ensureAuthenticated);

  // Listar notificações
  app.get("/notifications", async (request, reply) => {
    try {
      const query = request.query as { gym_id?: string; page?: string; pageSize?: string };
      const queryGymId = query.gym_id ? parseInt(query.gym_id, 10) : undefined;
      const gym_id = resolveListGymId(request, queryGymId);
      const page = query.page ? parseInt(query.page, 10) : 1;
      const pageSize = query.pageSize ? parseInt(query.pageSize, 10) : 50;

      const u = assertAuthenticated(request);
      const where =
        u.role === "MASTER"
          ? gym_id != null
            ? { gym_id }
            : {}
          : {
              OR: [{ gym_id: u.gym_id! }, { gym_id: null }],
            };

      const [notifications, total, unreadCount] = await Promise.all([
        prisma.notification.findMany({
          where,
          orderBy: { created_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        prisma.notification.count({ where }),
        prisma.notification.count({ where: { ...where, read: false } }),
      ]);

      return reply.status(200).send({ data: notifications, total, page, pageSize, totalPages: Math.ceil(total / pageSize), unreadCount });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  // Marcar uma notificação como lida
  app.post("/notifications/read", async (request, reply) => {
    try {
      const { id } = request.body as { id: number };
      const n = await prisma.notification.findUnique({ where: { id } });
      if (!n) {
        return reply.status(404).send({ message: "Notificação não encontrada" });
      }
      assertNotificationReadable(request, n.gym_id);
      await prisma.notification.update({ where: { id }, data: { read: true } });
      return reply.status(200).send({ message: "Marked as read" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  // Marcar todas como lidas
  app.post("/notifications/read-all", async (request, reply) => {
    try {
      const u = assertAuthenticated(request);
      if (u.role === "MASTER") {
        await prisma.notification.updateMany({ data: { read: true } });
      } else {
        if (u.gym_id == null) {
          return reply.status(403).send({ message: "Administrador sem academia vinculada" });
        }
        await prisma.notification.updateMany({
          where: { OR: [{ gym_id: u.gym_id }, { gym_id: null }] },
          data: { read: true },
        });
      }
      return reply.status(200).send({ message: "All marked as read" });
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });

  // Criar notificação (uso interno/sistema)
  app.post("/notifications", async (request, reply) => {
    try {
      requireMaster(request);
      const body = request.body as { gym_id?: number; type: string; title: string; message: string };
      const notification = await prisma.notification.create({ data: body });
      return reply.status(201).send(notification);
    } catch (error: any) {
      app.log.error(error);
      return reply.status(500).send({ message: "Internal server error" });
    }
  });
}
