import type { FastifyRequest } from "fastify";
import { AppError } from "../../errors/AppError";

export type AuthUser = NonNullable<FastifyRequest["user"]>;

export function assertAuthenticated(request: FastifyRequest): AuthUser {
  if (!request.user) {
    throw new AppError("Não autenticado", 401);
  }
  return request.user;
}

export function requireMaster(request: FastifyRequest): AuthUser {
  const u = assertAuthenticated(request);
  if (u.role !== "MASTER") {
    throw new AppError("Acesso restrito à matriz", 403);
  }
  return u;
}

/**
 * Listagens: MASTER pode filtrar por academia via query; GYM_ADMIN só enxerga a própria unidade.
 */
export function resolveListGymId(
  request: FastifyRequest,
  queryGymId?: number
): number | undefined {
  const u = assertAuthenticated(request);
  if (u.role === "MASTER") {
    return queryGymId;
  }
  if (u.gym_id == null) {
    throw new AppError("Administrador de unidade sem academia vinculada", 403);
  }
  return u.gym_id;
}

export function assertGymAccess(request: FastifyRequest, resourceGymId: number): void {
  const u = assertAuthenticated(request);
  if (u.role === "MASTER") {
    return;
  }
  if (u.gym_id == null || u.gym_id !== resourceGymId) {
    throw new AppError("Sem permissão para este recurso", 403);
  }
}

export function assertNotificationReadable(
  request: FastifyRequest,
  notificationGymId: number | null
): void {
  const u = assertAuthenticated(request);
  if (u.role === "MASTER") {
    return;
  }
  if (u.gym_id == null) {
    throw new AppError("Administrador de unidade sem academia vinculada", 403);
  }
  if (notificationGymId != null && notificationGymId !== u.gym_id) {
    throw new AppError("Sem permissão para esta notificação", 403);
  }
}
