export interface EdgeGeometry {
  d: string;
  angle: number;
  controlX: number;
  controlY: number;
  curved: boolean;
}

/** Curva só quando há aresta nos dois sentidos; o desvio separa as setas. */
export function edgeGeometry(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  offset = 0
): EdgeGeometry {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;

  if (!offset) {
    return {
      d: `M ${x1} ${y1} L ${x2} ${y2}`,
      angle: Math.atan2(dy, dx),
      controlX: x2,
      controlY: y2,
      curved: false,
    };
  }

  const nx = -dy / len;
  const ny = dx / len;
  const controlX = (x1 + x2) / 2 + nx * offset;
  const controlY = (y1 + y2) / 2 + ny * offset;

  return {
    d: `M ${x1} ${y1} Q ${controlX} ${controlY} ${x2} ${y2}`,
    angle: Math.atan2(y2 - controlY, x2 - controlX),
    controlX,
    controlY,
    curved: true,
  };
}

/** Sinal consistente: as duas direções curvam para lados visuais opostos. */
export function reciprocalOffset(length: number): number {
  return Math.min(28, Math.max(8, length * 0.08));
}
