import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const authSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export class AuthenticateUserUseCase {
  async execute(data: z.infer<typeof authSchema>) {
    const { email, password } = authSchema.parse(data);

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user || user.disabled_at !== null) {
      throw new AppError("Incorrect email or password", 401);
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      throw new AppError("Incorrect email or password", 401);
    }

    if (user.role === "GYM_ADMIN" && user.gym_id == null) {
      throw new AppError("Administrador de unidade sem academia vinculada. Contate a matriz.", 403);
    }

    const secret = process.env.JWT_SECRET || "default_dev_secret_123";

    const token = jwt.sign(
      {
        role: user.role,
        gym_id: user.gym_id ?? null,
      },
      secret,
      {
        subject: user.id.toString(),
        expiresIn: "6h",
      }
    );

    const { password_hash: _, ...userWithoutPassword } = user;

    return {
      user: userWithoutPassword,
      token,
    };
  }
}
