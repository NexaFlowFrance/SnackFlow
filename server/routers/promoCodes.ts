import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { computePromoDiscount } from "../pricing";
import { snackAdminProcedure } from "./_procedures";

const codeSchema = z
  .string()
  .trim()
  .min(3, "3 caractères minimum")
  .max(20)
  .regex(/^[A-Za-z0-9_-]+$/, "Lettres, chiffres, tirets uniquement")
  .transform(code => code.toUpperCase());

const promoFields = {
  description: z.string().trim().max(200).optional(),
  /** "percentage" : value est un pourcentage · "discount" : value est un montant en centimes */
  type: z.enum(["percentage", "discount"]),
  value: z.number().int().min(1).max(1000000),
  usageLimit: z.number().int().min(1).optional(),
  usagePerCustomer: z.number().int().min(1).max(100).default(1),
  minOrderAmount: z.number().int().min(0).default(0),
  validFrom: z.date(),
  validUntil: z.date().optional(),
};

function assertValidValue(type: string | undefined, value: number | undefined) {
  if (type === "percentage" && value !== undefined && value > 100) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Un pourcentage ne peut pas dépasser 100" });
  }
}

/** Codes promo du restaurant. L'application à une commande est faite par le serveur, à la commande. */
export const promoCodesRouter = router({
  list: snackAdminProcedure.query(({ ctx }) => db.getPromoCodes(ctx.snack.id)),

  create: snackAdminProcedure
    .input(z.object({ code: codeSchema, ...promoFields }))
    .mutation(async ({ ctx, input }) => {
      assertValidValue(input.type, input.value);
      if (await db.getPromoCodeByCode(input.code, ctx.snack.id)) {
        throw new TRPCError({ code: "CONFLICT", message: "Ce code promo existe déjà" });
      }
      await db.createPromoCode(ctx.snack.id, input);
      return { success: true };
    }),

  update: snackAdminProcedure
    .input(
      z.object({
        id: z.number().int(),
        description: promoFields.description,
        type: promoFields.type.optional(),
        value: promoFields.value.optional(),
        usageLimit: promoFields.usageLimit,
        usagePerCustomer: z.number().int().min(1).max(100).optional(),
        minOrderAmount: z.number().int().min(0).optional(),
        validFrom: z.date().optional(),
        validUntil: z.date().optional(),
        isActive: z.boolean().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const existing = await db.getPromoCodeById(input.id, ctx.snack.id);
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Code promo introuvable" });
      assertValidValue(input.type ?? existing.type, input.value ?? existing.value);
      const { id, ...data } = input;
      await db.updatePromoCode(id, ctx.snack.id, data);
      return { success: true };
    }),

  delete: snackAdminProcedure.input(z.object({ id: z.number().int() })).mutation(async ({ ctx, input }) => {
    await db.deletePromoCode(input.id, ctx.snack.id);
    return { success: true };
  }),

  /**
   * Aperçu de la remise pour le client, avant de commander.
   * Le montant réellement appliqué est recalculé par le serveur à la commande.
   */
  preview: publicProcedure
    .input(
      z.object({
        code: z.string().trim().min(1).max(40),
        snackSlug: z.string().max(80),
        customerEmail: z.string().trim().email().max(320),
        itemsTotal: z.number().int().min(0),
      }),
    )
    .query(async ({ input }) => {
      const snack = await db.getSnackBySlug(input.snackSlug);
      if (!snack) throw new TRPCError({ code: "NOT_FOUND", message: "Restaurant introuvable" });

      const result = await db.validatePromoCode(input.code, snack.id, input.customerEmail.toLowerCase(), input.itemsTotal);
      if (!result.valid || !result.promoCode) {
        return { valid: false as const, error: result.error || "Code promo invalide" };
      }
      return {
        valid: true as const,
        discountAmount: computePromoDiscount(result.promoCode, input.itemsTotal),
        description: result.promoCode.description as string | null,
      };
    }),
});
