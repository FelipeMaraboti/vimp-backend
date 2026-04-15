import { FastifyRequest, FastifyReply } from "fastify";
import jwt from "jsonwebtoken";
import { AppError } from "../../../errors/AppError.js";

interface TokenPayload {
  sub: string;
  role: string;
  gym_id: number | null;
}

export async function ensureAuthenticated(request: FastifyRequest, reply: FastifyReply) {
  const authHeader = request.headers.authorization;

  if (!authHeader) {
    throw new AppError("Token JWT missing", 401);
  }

  const [, token] = authHeader.split(" ");
  const secret = process.env.JWT_SECRET || "default_super_secret_for_jwt";

  if (!token) {
    throw new AppError("Token JWT missing", 401);
  }

  try {
    const decoded = jwt.verify(token, secret) as unknown as TokenPayload;
    request.user = {
      id: Number(decoded.sub),
      role: decoded.role,
      gym_id: decoded.gym_id ?? null,
    };
  } catch (error) {
    throw new AppError("Invalid or expired JWT token", 401);
  }
}
