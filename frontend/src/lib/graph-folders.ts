import type { SimulationNodeDatum } from "d3-force";

export interface FolderNode extends SimulationNodeDatum {
  path: string;
  x: number;
  y: number;
  linkCount: number;
}

export interface FolderGroup {
  key: string;
  depth: number;
  label: string;
  parent: string | null;
  members: FolderNode[];
}

export interface FolderIndex {
  groups: FolderGroup[];
  byKey: Map<string, FolderGroup>;
}

export interface FolderHull {
  key: string;
  depth: number;
  label: string;
  cx: number;
  cy: number;
  r: number;
  members: FolderNode[];
}

export const HULL_PAD = 26;
export const HULL_CHILD_GAP = 18;
export const FOLDER_GAP = 12;

function relative(path: string, docsRoot: string): string | null {
  const root = docsRoot.replace(/\/+$/, "");
  if (!root) return path;
  if (path === root) return "";
  if (!path.startsWith(root + "/")) return null;
  return path.slice(root.length + 1);
}

function isNested(a: string, b: string) {
  return b.startsWith(a + "/") || a.startsWith(b + "/");
}

export function indexFolders(nodes: FolderNode[], docsRoot: string): FolderIndex {
  const groups = new Map<string, FolderNode[]>();

  for (const node of nodes) {
    const rel = relative(node.path, docsRoot);
    if (!rel) continue;
    const parts = rel.split("/");
    parts.pop(); // nome do arquivo
    for (let i = 1; i <= parts.length; i++) {
      const key = parts.slice(0, i).join("/");
      const list = groups.get(key) || [];
      list.push(node);
      groups.set(key, list);
    }
  }

  const list = Array.from(groups, ([key, members]) => {
    const segments = key.split("/");
    return {
      key,
      depth: segments.length,
      label: segments[segments.length - 1] || key,
      parent: segments.length > 1 ? segments.slice(0, -1).join("/") : null,
      members,
    };
  });

  return {
    groups: list,
    byKey: new Map(list.map((group) => [group.key, group])),
  };
}

/** Círculos finais: cada pai cresce até conter os filhos. */
export function computeHulls(
  index: FolderIndex,
  radiusOf: (node: FolderNode) => number
): FolderHull[] {
  const hulls: FolderHull[] = [];

  for (const group of index.groups) {
    if (!group.members.length) continue;
    let cx = 0;
    let cy = 0;
    for (const member of group.members) {
      cx += member.x;
      cy += member.y;
    }
    cx /= group.members.length;
    cy /= group.members.length;

    let r = 0;
    for (const member of group.members) {
      r = Math.max(r, Math.hypot(member.x - cx, member.y - cy) + radiusOf(member));
    }

    hulls.push({
      key: group.key,
      depth: group.depth,
      label: group.label,
      cx,
      cy,
      r: r + HULL_PAD,
      members: group.members,
    });
  }

  const byKey = new Map(hulls.map((hull) => [hull.key, hull]));
  for (const hull of [...hulls].sort((a, b) => b.depth - a.depth)) {
    const parent = index.byKey.get(hull.key)?.parent;
    if (!parent) continue;
    const parentHull = byKey.get(parent);
    if (!parentHull) continue;
    parentHull.r = Math.max(
      parentHull.r,
      Math.hypot(hull.cx - parentHull.cx, hull.cy - parentHull.cy) +
        hull.r +
        HULL_CHILD_GAP
    );
  }

  return hulls.sort((a, b) => a.depth - b.depth);
}

function pushApart(a: FolderHull, b: FolderHull, amount: number) {
  let dx = a.cx - b.cx;
  let dy = a.cy - b.cy;
  let distance = Math.hypot(dx, dy);

  if (distance < 0.001) {
    const angle = ((a.key.length * 37 + b.key.length * 17) % 360) * (Math.PI / 180);
    dx = Math.cos(angle);
    dy = Math.sin(angle);
    distance = 1;
  }

  const ux = (dx / distance) * amount;
  const uy = (dy / distance) * amount;

  for (const node of a.members) {
    node.x += ux;
    node.y += uy;
    if (node.vx !== undefined) node.vx = 0;
    if (node.vy !== undefined) node.vy = 0;
  }
  for (const node of b.members) {
    node.x -= ux;
    node.y -= uy;
    if (node.vx !== undefined) node.vx = 0;
    if (node.vy !== undefined) node.vy = 0;
  }
}

/** Garante visualmente que pastas sem parentesco não se sobreponham. */
export function separateFolders(
  index: FolderIndex,
  radiusOf: (node: FolderNode) => number,
  gap = FOLDER_GAP
): boolean {
  let changed = false;

  for (let iteration = 0; iteration < 200; iteration++) {
    const hulls = computeHulls(index, radiusOf);
    let moved = false;

    for (let i = 0; i < hulls.length; i++) {
      for (let j = i + 1; j < hulls.length; j++) {
        const a = hulls[i];
        const b = hulls[j];
        if (isNested(a.key, b.key)) continue;

        const distance = Math.hypot(a.cx - b.cx, a.cy - b.cy);
        const target = a.r + b.r + gap;
        if (distance >= target - 0.01) continue;

        // meia correção por passo: várias pastas sobrepostas convergem sem oscilar
        pushApart(a, b, (target - distance) / 4 + 0.25);
        moved = true;
        changed = true;
      }
    }

    if (!moved) break;
  }

  return changed;
}

/** Força de separação usada pelo d3-force durante o assentamento. */
export function folderForce(
  index: FolderIndex,
  radiusOf: (node: FolderNode) => number,
  gap = FOLDER_GAP
) {
  const force = (alpha: number) => {
    if (alpha <= 0) return;
    const hulls = computeHulls(index, radiusOf);
    const strength = Math.min(1, alpha * 2) * 0.35;

    for (let i = 0; i < hulls.length; i++) {
      for (let j = i + 1; j < hulls.length; j++) {
        const a = hulls[i];
        const b = hulls[j];
        if (isNested(a.key, b.key)) continue;

        let dx = a.cx - b.cx;
        let dy = a.cy - b.cy;
        let distance = Math.hypot(dx, dy);
        const target = a.r + b.r + gap;
        if (distance >= target) continue;

        if (distance < 0.001) {
          const angle = ((a.key.length * 37 + b.key.length * 17) % 360) * (Math.PI / 180);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          distance = 1;
        }

        const push = (target - distance) * strength;
        const ux = (dx / distance) * push;
        const uy = (dy / distance) * push;

        for (const node of a.members) {
          node.vx = (node.vx || 0) + ux;
          node.vy = (node.vy || 0) + uy;
        }
        for (const node of b.members) {
          node.vx = (node.vx || 0) - ux;
          node.vy = (node.vy || 0) - uy;
        }
      }
    }
  };

  return force;
}
