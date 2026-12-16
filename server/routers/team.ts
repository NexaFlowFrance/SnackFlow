import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { router } from "../_core/trpc";
import * as db from "../db";
import { snackOwnerProcedure } from "./_procedures";
import { passwordSchema } from "./users";

/**
 * Comptes de l'équipe du restaurant.
 *
 * Le responsable crée des comptes « équipe » pour la cuisine ou le comptoir :
 * ils gèrent les commandes et le menu, mais n'ont pas accès aux réglages
 * sensibles (paiement, emails, comptes).
 */

async function teamMembers(snackId: number) {
  // En mode un seul restaurant, tous les comptes de l'installation font partie de l'équipe
  const members = db.isStandaloneMode()
    ? await db.getAllUsersWithSnacks()
    : (await db.getAllUsersWithSnacks()).filter(u => u.snackId === snackId);
  return members;
}

async function assertMember(userId: number, snackId: number) {
  const member = (await teamMembers(snackId)).find(u => u.id === userId);
  if (!member) throw new TRPCError({ code: "NOT_FOUND", message: "Compte introuvable" });
  if (member.role === "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Ce compte ne peut pas être modifié ici" });
  }
  return member;
}

export const teamRouter = router({
  list: snackOwnerProcedure.query(async ({ ctx }) =>
    (await teamMembers(ctx.snack.id)).map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isOwner: u.role === "admin" || u.id === ctx.snack.ownerId,
      isYou: u.id === ctx.user.id,
      lastSignedIn: u.lastSignedIn,
    })),
  ),

  create: snackOwnerProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(80),
        email: z.string().trim().toLowerCase().email().max(320),
        password: passwordSchema,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (await db.getUserByEmail(input.email)) {
        throw new TRPCError({ code: "CONFLICT", message: "Un compte existe déjà avec cet email" });
      }
      // Celui qui crée l'équipe devient officiellement le responsable du restaurant,
      // pour que les comptes qu'il crée ne soient jamais considérés comme responsables.
      if (ctx.user.role !== "admin" && ctx.snack.ownerId !== ctx.user.id) {
        await db.updateSnack(ctx.snack.id, { ownerId: ctx.user.id });
      }
      const userId = await db.createUserWithPassword({
        name: input.name,
        email: input.email,
        password: input.password,
        role: "user",
        snackId: ctx.snack.id,
        loginMethod: "local",
      });
      return { userId };
    }),

  resetPassword: snackOwnerProcedure
    .input(z.object({ userId: z.number().int(), newPassword: passwordSchema }))
    .mutation(async ({ ctx, input }) => {
      await assertMember(input.userId, ctx.snack.id);
      await db.setUserPassword(input.userId, input.newPassword);
      return { success: true };
    }),

  remove: snackOwnerProcedure.input(z.object({ userId: z.number().int() })).mutation(async ({ ctx, input }) => {
    if (input.userId === ctx.user.id) {
      throw new TRPCError({ code: "FORBIDDEN", message: "Vous ne pouvez pas supprimer votre propre compte" });
    }
    await assertMember(input.userId, ctx.snack.id);
    await db.deleteUser(input.userId);
    return { success: true };
  }),
});
