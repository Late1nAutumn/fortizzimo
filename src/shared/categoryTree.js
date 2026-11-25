// Pure helpers over the flat category list [{id, parentId, name, position}] (FR-94).

/** Map parentId (null for roots) -> children sorted by position. */
export function childrenMap(nodes) {
  const m = new Map();
  for (const n of nodes) {
    const k = n.parentId ?? null;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(n);
  }
  for (const list of m.values()) list.sort((a, b) => a.position - b.position || a.id - b.id);
  return m;
}

/** Depth-first pre-order of the subtree rooted at rootId (null = whole forest), with depth. */
export function preorder(nodes, rootId = null) {
  const kids = childrenMap(nodes);
  const out = [];
  const walk = (n, depth) => {
    out.push({ node: n, depth });
    for (const c of kids.get(n.id) || []) walk(c, depth + 1);
  };
  if (rootId == null) {
    for (const r of kids.get(null) || []) walk(r, 0);
  } else {
    const root = nodes.find((n) => n.id === rootId);
    if (root) walk(root, 0);
  }
  return out;
}

/** Ids of the subtree rooted at id (inclusive), in pre-order. */
export function subtreeIds(nodes, id) {
  return preorder(nodes, id).map((e) => e.node.id);
}

/** Root-to-node list of names. */
export function pathOf(nodes, id) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out = [];
  for (let n = byId.get(id); n; n = byId.get(n.parentId)) out.unshift(n.name);
  return out;
}
