// Manual category tree (FR-94).

// Virtual node listing albums that are not in any category.
export const UNCATEGORIZED = 'uncategorized';

export const CATEGORY_VIEW_MODE = Object.freeze({
  TRACKS: 'tracks',
  ALBUMS: 'albums',
});

// Where a dragged category lands relative to the node it is dropped on.
export const CATEGORY_DROP = Object.freeze({
  BEFORE: 'before',
  INSIDE: 'inside',
  AFTER: 'after',
});
// Top / bottom share of a node row that means "before" / "after" instead of "inside".
export const CATEGORY_DROP_EDGE_RATIO = 0.25;

export const DND_MIME = Object.freeze({
  ALBUMS: 'application/x-fz-albums',
  CATEGORY: 'application/x-fz-category',
  TRACKS: 'application/x-fz-tracks',
  PLAYLIST: 'application/x-fz-playlist',
});

export const CATEGORY_NAME_MAX = 120;
export const CATEGORY_TREE_WIDTH = 260;
export const CATEGORY_INDENT_PX = 14;
