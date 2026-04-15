import "fastify";

declare module "fastify" {
  export interface FastifyRequest {
    user?: {
      id: number;
      role: string;
      gym_id: number | null;
    };
  }
}
