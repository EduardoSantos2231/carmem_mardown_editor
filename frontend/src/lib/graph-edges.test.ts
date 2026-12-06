import { describe, expect, it } from "vitest";
import { edgeGeometry, reciprocalOffset } from "@/lib/graph-edges";

describe("graph-edges", () => {
  it("desenha reta quando não há aresta recíproca", () => {
    const edge = edgeGeometry(0, 0, 100, 0);
    expect(edge.curved).toBe(false);
    expect(edge.d).toContain("L 100 0");
    expect(edge.angle).toBeCloseTo(0);
  });

  it("separa A->B e B->A em lados opostos", () => {
    const length = Math.hypot(100, 0);
    const ab = edgeGeometry(0, 0, 100, 0, reciprocalOffset(length));
    const ba = edgeGeometry(100, 0, 0, 0, reciprocalOffset(length));

    expect(ab.curved).toBe(true);
    expect(ba.curved).toBe(true);
    expect(Math.sign(ab.controlY)).toBe(-Math.sign(ba.controlY));
  });

  it("aponta a seta para o destino", () => {
    const forward = edgeGeometry(0, 0, 100, 0);
    const backward = edgeGeometry(100, 0, 0, 0);
    expect(forward.angle).toBeCloseTo(0);
    expect(Math.abs(backward.angle)).toBeCloseTo(Math.PI);
  });
});
