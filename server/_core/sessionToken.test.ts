import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  orderKey,
  passwordVersion,
  signSessionCookie,
  signToken,
  verifyOrderKey,
  verifySessionCookie,
  verifyToken,
} from "./sessionToken";

beforeEach(() => {
  process.env.JWT_SECRET = "un-secret-de-test-suffisamment-long-0123456789";
});
afterEach(() => {
  vi.useRealTimers();
});

describe("cookie de session", () => {
  it("accepte un cookie signé par le serveur", () => {
    const cookie = signSessionCookie({ id: 7, email: "chef@example.com", role: "admin", snackId: 1, pv: "abc" });
    expect(verifySessionCookie(cookie)).toMatchObject({ id: 7, email: "chef@example.com", role: "admin", pv: "abc" });
  });

  it("rejette un cookie fabriqué à la main (ancien format JSON)", () => {
    expect(verifySessionCookie(JSON.stringify({ id: 1, role: "admin" }))).toBeNull();
  });

  it("rejette un cookie dont le contenu a été modifié", () => {
    const cookie = signSessionCookie({ id: 7, role: "user" });
    const [, signature] = cookie.split(".");
    const forged = Buffer.from(JSON.stringify({ id: 7, role: "admin", iat: Date.now() })).toString("base64url");
    expect(verifySessionCookie(`${forged}.${signature}`)).toBeNull();
  });

  it("rejette un cookie signé avec un autre secret", () => {
    const cookie = signSessionCookie({ id: 7 });
    process.env.JWT_SECRET = "un-autre-secret-de-test-suffisamment-long-98765";
    expect(verifySessionCookie(cookie)).toBeNull();
  });

  it("expire au bout de 30 jours", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const cookie = signSessionCookie({ id: 7 });
    vi.setSystemTime(new Date("2026-01-30T00:00:00Z"));
    expect(verifySessionCookie(cookie)).not.toBeNull();
    vi.setSystemTime(new Date("2026-02-01T00:00:00Z"));
    expect(verifySessionCookie(cookie)).toBeNull();
  });

  it("rejette les valeurs absurdes", () => {
    for (const value of [undefined, null, "", "abc", ".", "a.b", 42]) {
      expect(verifySessionCookie(value)).toBeNull();
    }
  });
});

describe("empreinte du mot de passe", () => {
  it("change quand le mot de passe change, sans révéler le hash", () => {
    const a = passwordVersion("$2a$12$hashA");
    const b = passwordVersion("$2a$12$hashB");
    expect(a).not.toBe(b);
    expect(a).toHaveLength(12);
    expect(a).not.toContain("hashA");
  });
});

describe("jetons à usage précis", () => {
  it("fait l'aller-retour pour le même but", () => {
    const token = signToken("personal-data", { snackId: 1, email: "a@b.fr" }, 60_000);
    expect(verifyToken("personal-data", token)).toMatchObject({ snackId: 1, email: "a@b.fr" });
  });

  it("refuse un jeton utilisé pour un autre but", () => {
    const token = signToken("unsubscribe", { snackId: 1, email: "a@b.fr" }, 60_000);
    expect(verifyToken("personal-data", token)).toBeNull();
  });

  it("ne peut pas servir de cookie de session", () => {
    const token = signToken("unsubscribe", { id: 1, role: "admin", iat: Date.now() }, 60_000);
    expect(verifySessionCookie(token)).toBeNull();
  });

  it("expire", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const token = signToken("personal-data", { email: "a@b.fr" }, 30 * 60_000);
    vi.setSystemTime(new Date("2026-01-01T00:31:00Z"));
    expect(verifyToken("personal-data", token)).toBeNull();
  });
});

describe("clé de commande", () => {
  it("est liée à l'identifiant et au numéro de la commande", () => {
    const key = orderKey(42, "JEDU0001");
    expect(verifyOrderKey(42, "JEDU0001", key)).toBe(true);
    expect(verifyOrderKey(43, "JEDU0001", key)).toBe(false);
    expect(verifyOrderKey(42, "JEDU0002", key)).toBe(false);
    expect(verifyOrderKey(42, "JEDU0001", "x".repeat(24))).toBe(false);
    expect(verifyOrderKey(42, "JEDU0001", undefined)).toBe(false);
  });
});
