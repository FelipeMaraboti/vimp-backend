import "dotenv/config";
import fastify from "fastify";
import fastifyCors from "@fastify/cors";
import { gymsRoutes } from "../modules/gyms/infra/http/routes";
import { usersRoutes } from "../modules/users/infra/http/routes";
import { authRoutes } from "../modules/auth/infra/http/routes";
import { plansRoutes } from "../modules/plans/infra/http/routes";
import { studentsRoutes } from "../modules/students/infra/http/routes";
import { membershipsRoutes } from "../modules/memberships/infra/http/routes";
import { turnstilesRoutes } from "../modules/turnstiles/infra/http/routes";
import { startTCPServer } from "../modules/access-control/infra/tcp/server";
import { accessLogsRoutes } from "../modules/access-control/infra/http/routes";
import { reportsRoutes } from "../modules/reports/infra/http/routes";
import { notificationsRoutes } from "../modules/notifications/infra/http/routes";

export const app = fastify({ logger: true });

app.get("/ping", async (request, reply) => {
  return { message: "pong", timestamp: new Date().toISOString() };
});

export async function bootstrap() {
  try {
    const origins = process.env.FRONTEND_URL 
      ? process.env.FRONTEND_URL.split(",").map(o => o.trim()) 
      : ["http://localhost:8080", "http://localhost:5173", "http://localhost:3000"];

    app.register(fastifyCors, {
      origin: (origin, cb) => {
        if (!origin || origins.includes(origin) || origin.endsWith(".vercel.app") || origin.includes("ngrok-free.app")) {
          cb(null, true);
          return;
        }
        cb(new Error("Not allowed by CORS"), false);
      },
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    });

    app.register(gymsRoutes);
    app.register(usersRoutes);
    app.register(authRoutes);
    app.register(plansRoutes);
    app.register(studentsRoutes);
    app.register(membershipsRoutes);
    app.register(turnstilesRoutes);
    app.register(accessLogsRoutes);
    app.register(reportsRoutes);
    app.register(notificationsRoutes);

    // Registro de Websocket
    const { default: fastifyWebsocket } = await import("@fastify/websocket");
    const { WebsocketRegistry } = await import("../shared/infra/http/WebsocketRegistry");
    
    app.register(fastifyWebsocket);
    app.register(async (fastify) => {
      fastify.get("/ws", { websocket: true }, (socket, req) => {
        const registry = WebsocketRegistry.getInstance();
        registry.add(socket);
        console.log("[WS] Novo cliente conectado");

        socket.on("close", () => {
          registry.remove(socket);
          console.log("[WS] Cliente desconectado");
        });
      });
    });
    
    // Inicia o daemon TCP paralelamente ao Fastify HTTP
    startTCPServer();

    const port = process.env.PORT ? Number(process.env.PORT) : 3333;
    await app.listen({ port, host: "0.0.0.0" });

    console.log(`🚀 HTTP Server running on http://localhost:${port}`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
}

bootstrap();
