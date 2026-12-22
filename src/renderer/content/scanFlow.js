// The scan's recognition logic as a graph (docs/library-standard.md, src/scanner/*).
// One source for both the SVG flowchart and the "Copy as Mermaid" text.
// Keep it in step with the scanner: walk -> diff -> read -> buildTracks -> regroup -> coverPhase.
import { FLOW_NODE_KIND as K } from '../../shared/constants/index.js';

// col: 0 left branch, 1 main path, 2 right branch, 3 CUE lane. row: top to bottom.
export const FLOW_NODES = Object.freeze([
  { id: 'root', kind: K.TERMINAL, col: 1, row: 0, lines: ['Library folder'] },
  { id: 'walk', kind: K.STEP, col: 1, row: 1, lines: ['Walk all folders', 'skip excluded folders'] },
  { id: 'kind', kind: K.DECISION, col: 1, row: 2, lines: ['File kind', 'by extension?'] },
  { id: 'image', kind: K.OUTCOME, col: 0, row: 2, lines: ['Images', 'kept as cover candidates'] },
  { id: 'cue', kind: K.STEP, col: 3, row: 2, lines: ['CUE sheet', 'detect encoding,', 'find its FILE audio'] },
  { id: 'changed', kind: K.DECISION, col: 1, row: 3, lines: ['New or changed?', 'size, mtime, failed before'] },
  { id: 'reuse', kind: K.STEP, col: 2, row: 3, lines: ['Reuse saved tags'] },
  { id: 'read', kind: K.STEP, col: 1, row: 4, lines: ['Read tags and stream', '(music-metadata)'] },
  { id: 'error', kind: K.OUTCOME, col: 0, row: 4, lines: ['Scan Report error', 'retried next scan'] },
  { id: 'video', kind: K.DECISION, col: 1, row: 5, lines: ['Has a video stream?'] },
  { id: 'skip', kind: K.OUTCOME, col: 0, row: 5, lines: ['Not a track', '(any extension)'] },
  { id: 'tracks', kind: K.STEP, col: 1, row: 6, lines: ['Build tracks', 'CUE audio: one track', 'per TRACK entry'] },
  { id: 'hasAlbum', kind: K.DECISION, col: 1, row: 7, lines: ['ALBUM tag set?'] },
  { id: 'single', kind: K.STEP, col: 0, row: 7, lines: ['Single', '(listed under Singles)'] },
  {
    id: 'group', kind: K.STEP, col: 1, row: 8,
    lines: ['Group: album artist + album', 'mixed artists → Various Artists', 'CD1 / Disc 1 folders join parent'],
  },
  { id: 'shared', kind: K.DECISION, col: 1, row: 9, lines: ['Folder unit holds 2+', 'albums or singles?'] },
  {
    id: 'sharedCover', kind: K.STEP, col: 2, row: 9,
    lines: ['Shared folder cover', 'manual → embedded →', 'same-name image →', 'album-name image'],
  },
  { id: 'isSingle', kind: K.DECISION, col: 1, row: 10, lines: ['Single?'] },
  {
    id: 'singleCover', kind: K.STEP, col: 0, row: 10,
    lines: ['Single cover', 'manual → embedded →', 'cover/folder/front →', 'same-name → only image'],
  },
  {
    id: 'albumCover', kind: K.STEP, col: 1, row: 11,
    lines: ['Album cover', 'manual → cover/folder/front →', 'Disc 1 cover → embedded →', 'only image'],
  },
  { id: 'done', kind: K.TERMINAL, col: 1, row: 12, lines: ['Albums, singles, covers', 'and the Scan Report'] },
]);

export const FLOW_EDGES = Object.freeze([
  { from: 'root', to: 'walk' },
  { from: 'walk', to: 'kind' },
  { from: 'kind', to: 'image', label: 'image' },
  { from: 'kind', to: 'cue', label: 'cue' },
  { from: 'kind', to: 'changed', label: 'audio' },
  { from: 'changed', to: 'reuse', label: 'no' },
  { from: 'changed', to: 'read', label: 'yes' },
  { from: 'read', to: 'error', label: 'unreadable' },
  { from: 'read', to: 'video' },
  { from: 'video', to: 'skip', label: 'yes' },
  { from: 'video', to: 'tracks', label: 'no' },
  { from: 'reuse', to: 'tracks' },
  { from: 'cue', to: 'tracks' },
  { from: 'tracks', to: 'hasAlbum' },
  { from: 'hasAlbum', to: 'single', label: 'no' },
  { from: 'hasAlbum', to: 'group', label: 'yes' },
  { from: 'single', to: 'shared' },
  { from: 'group', to: 'shared' },
  { from: 'shared', to: 'sharedCover', label: 'yes' },
  { from: 'shared', to: 'isSingle', label: 'no' },
  { from: 'isSingle', to: 'singleCover', label: 'yes' },
  { from: 'isSingle', to: 'albumCover', label: 'no' },
  { from: 'sharedCover', to: 'done' },
  { from: 'singleCover', to: 'done' },
  { from: 'albumCover', to: 'done' },
]);

const MERMAID_SHAPE = Object.freeze({
  [K.TERMINAL]: ['([', '])'],
  [K.STEP]: ['[', ']'],
  [K.DECISION]: ['{', '}'],
  [K.OUTCOME]: ['[/', '/]'],
});

/** The same graph as Mermaid flowchart text, for pasting into an AI chat or a Markdown file. */
export function flowToMermaid() {
  const quote = (lines) => `"${lines.join('<br/>').replace(/"/g, '#quot;')}"`;
  const out = ['flowchart TD'];
  for (const n of FLOW_NODES) {
    const [open, close] = MERMAID_SHAPE[n.kind];
    out.push(`  ${n.id}${open}${quote(n.lines)}${close}`);
  }
  for (const e of FLOW_EDGES) out.push(`  ${e.from} -->${e.label ? `|${e.label}|` : ''} ${e.to}`);
  return `${out.join('\n')}\n`;
}
