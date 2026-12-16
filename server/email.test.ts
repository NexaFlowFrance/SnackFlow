import { describe, expect, it } from "vitest";
import { escapeHtml } from "./email";

describe("échappement HTML des emails", () => {
  it("neutralise les balises et les guillemets", () => {
    expect(escapeHtml(`<a href="https://piege.example">Cliquez</a>`)).toBe(
      "&lt;a href=&quot;https://piege.example&quot;&gt;Cliquez&lt;/a&gt;",
    );
    expect(escapeHtml("Tom & Jerry's")).toBe("Tom &amp; Jerry&#39;s");
  });

  it("accepte les valeurs absentes", () => {
    expect(escapeHtml(null)).toBe("");
    expect(escapeHtml(undefined)).toBe("");
  });
});
