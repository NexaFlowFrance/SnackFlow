import { publicProcedure, router } from "./trpc";
import { isStandaloneMode } from "../db";

export const systemRouter = router({
  /** Informations publiques sur l'installation, lues par le frontend au démarrage. */
  info: publicProcedure.query(() => ({
    isStandaloneMode: isStandaloneMode(),
  })),
});
