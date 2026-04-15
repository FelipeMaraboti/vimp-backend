import { prisma } from "../../../shared/infra/database/prisma";

export interface AccessResult {
  allowed: boolean;
  message: string;
  studentName?: string;
}

export class ValidateAccessUseCase {
  async execute(turnstile_identifier: string, biometric_or_access_code: string): Promise<AccessResult> {
    let turnstile = await prisma.turnstile.findUnique({
      where: { identifier: turnstile_identifier }
    });

    if (!turnstile || turnstile.disabled_at !== null) {
      // Regra de Ouro: Se não encontrar pelo ID técnico, mas houver apenas 1 catraca ativa no sistema, use ela.
      // Isso facilita o "Plug & Play" para o usuário final.
      const activeTurnstiles = await prisma.turnstile.findMany({
        where: { disabled_at: null }
      });

      if (activeTurnstiles.length === 1) {
        turnstile = activeTurnstiles[0] as any;
      } else {
        return { allowed: false, message: "TURNSTILE_NOT_FOUND_OR_DISABLED" };
      }
    }

    // Garantia final para o TypeScript
    if (!turnstile) {
        return { allowed: false, message: "TURNSTILE_NOT_FOUND_OR_DISABLED" };
    }

    // Primeiro, tenta encontrar se o código enviado é uma biometria na nossa nova galeria
    const biometry = await prisma.studentBiometry.findUnique({
        where: { template: biometric_or_access_code },
        include: {
            membership: {
                include: {
                    plan: true,
                    student: true
                }
            }
        }
    });

    let membership = biometry ? biometry.membership : null;

    // Se não for biometria, tenta buscar pelo access_code tradicional (senha)
    if (!membership) {
        membership = await prisma.studentGymMembership.findFirst({
            where: {
                gym_id: turnstile.gym_id,
                access_code: biometric_or_access_code,
                disabled_at: null,
            },
            include: {
                plan: true,
                student: true
            }
        });
    }

    if (!membership) {
        return { allowed: false, message: "ALUNO_NAO_ENCONTRADO_OU_SEM_MATRICULA" };
    }

    if (membership.status !== "ACTIVE") {
        await this.logAccess(membership.student_id, turnstile.gym_id, membership.id, turnstile.id, "DENIED", "MEMBERSHIP_INACTIVE");
        return { allowed: false, message: "MEMBERSHIP_INACTIVE" };
    }

    const todayDate = new Date();
    if (todayDate > membership.expires_at) {
        await this.logAccess(membership.student_id, turnstile.gym_id, membership.id, turnstile.id, "DENIED", "PLAN_EXPIRED");
        return { allowed: false, message: "PLAN_EXPIRED" };
    }

    const startOfToday = new Date(todayDate);
    startOfToday.setHours(0,0,0,0);
    const endOfToday = new Date(todayDate);
    endOfToday.setHours(23,59,59,999);

    const accessesToday = await prisma.accessLog.count({
        where: {
            student_id: membership.student_id,
            gym_id: turnstile.gym_id,
            status: "ALLOWED",
            access_date: {
                gte: startOfToday,
                lte: endOfToday
            }
        }
    });

    if (accessesToday >= membership.plan.daily_access_limit) {
        await this.logAccess(membership.student_id, turnstile.gym_id, membership.id, turnstile.id, "DENIED", "DAILY_LIMIT_REACHED");
        return { allowed: false, message: "DAILY_LIMIT_REACHED" };
    }

    // Liberado!
    await this.logAccess(membership.student_id, turnstile.gym_id, membership.id, turnstile.id, "ALLOWED", "SUCCESS");
    return { 
        allowed: true, 
        message: "SUCCESS",
        studentName: membership.student.full_name
    };
  }

  private async logAccess(student_id: number, gym_id: number, membership_id: number, turnstile_id: number, status: "ALLOWED" | "DENIED", reason: string) {
      await prisma.accessLog.create({
          data: {
              student_id,
              gym_id,
              membership_id,
              turnstile_id,
              status,
              reason,
              access_date: new Date(),
              access_time: new Date()
          }
      });
  }
}
