import { describe, expect, it } from "vitest";
import { en } from "./en";
import { detectLanguage, resolveLanguage } from "./language";
import { ptBR } from "./pt-BR";

/** Every key path of a messages object (functions and arrays count as leaves). */
function keyPaths(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" && !Array.isArray(v) ? keyPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("i18n", () => {
  it("English has exactly the same keys as Portuguese", () => {
    expect(keyPaths(en).sort()).toEqual(keyPaths(ptBR).sort());
    expect(en.format.weekdays).toHaveLength(7);
  });

  it("follows the system language until the user picks one", () => {
    expect(detectLanguage("pt-BR")).toBe("pt-BR");
    expect(detectLanguage("pt-PT")).toBe("pt-BR");
    expect(detectLanguage("en-US")).toBe("en");
    expect(detectLanguage("es-ES")).toBe("en");
    expect(resolveLanguage("en")).toBe("en");
    expect(resolveLanguage("pt-BR")).toBe("pt-BR");
  });
});
