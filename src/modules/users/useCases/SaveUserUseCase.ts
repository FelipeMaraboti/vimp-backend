import { prisma } from "../../../shared/infra/database/prisma";
import { AppError } from "../../../shared/errors/AppError";
import z from "zod";
import bcrypt from "bcryptjs";

const saveUserSchema = z.object({
  id: z.number().int(),
  gym_id: z.number().int().optional().nullable(),
  name: z.string().min(3),
  email: z.string().email(),
  password: z.string().min(6).optional(),
  role: z.enum(["MASTER", "GYM_ADMIN"])
});

export class SaveUserUseCase {
  async execute(data: z.infer<typeof saveUserSchema>) {
    const parsedData = saveUserSchema.parse(data);

    if (parsedData.id === 0) {
      if (!parsedData.password) {
        throw new AppError("Password is required for user creation", 400);
      }
      
      const existingUser = await prisma.user.findUnique({
        where: { email: parsedData.email },
      });

      if (existingUser) {
        throw new AppError("A user with this email already exists", 409);
      }

      const password_hash = await bcrypt.hash(parsedData.password, 8);

      const user = await prisma.user.create({
        data: {
          name: parsedData.name,
          email: parsedData.email,
          password_hash,
          role: parsedData.role,
          gym_id: parsedData.gym_id,
        },
      });

      const { password_hash: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    } else {
      const existingUser = await prisma.user.findUnique({
        where: { id: parsedData.id },
      });

      if (!existingUser) {
        throw new AppError("User not found", 404);
      }

      let password_hash = existingUser.password_hash;
      if (parsedData.password) {
         password_hash = await bcrypt.hash(parsedData.password, 8);
      }

      const user = await prisma.user.update({
        where: { id: parsedData.id },
        data: {
          name: parsedData.name,
          email: parsedData.email,
          role: parsedData.role,
          gym_id: parsedData.gym_id,
          password_hash
        },
      });

      const { password_hash: _, ...userWithoutPassword } = user;
      return userWithoutPassword;
    }
  }
}
