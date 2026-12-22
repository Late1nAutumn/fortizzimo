import './ScanFlowchart.css';
import {
  FLOW_NODE_KIND as K,
  FLOW_COL_X,
  FLOW_ROW_HEIGHT,
  FLOW_NODE_WIDTH,
  FLOW_LINE_HEIGHT,
  FLOW_NODE_PAD_Y,
  FLOW_DECISION_INSET,
  FLOW_MARGIN,
  FLOW_WIDTH,
  FLOW_ARROW_SIZE,
} from '../../shared/constants/index.js';
import { FLOW_NODES, FLOW_EDGES } from '../content/scanFlow.js';

// Static layout: every node sits on a grid cell; edges are orthogonal lines between them.
const ROW_CENTER = FLOW_ROW_HEIGHT / 2 - FLOW_NODE_PAD_Y;
const box = Object.fromEntries(
  FLOW_NODES.map((n) => {
    const h = n.lines.length * FLOW_LINE_HEIGHT + 2 * FLOW_NODE_PAD_Y;
    const cx = FLOW_COL_X[n.col];
    const cy = FLOW_MARGIN + n.row * FLOW_ROW_HEIGHT + ROW_CENTER;
    return [n.id, { ...n, cx, cy, h, left: cx - FLOW_NODE_WIDTH / 2, right: cx + FLOW_NODE_WIDTH / 2, top: cy - h / 2, bottom: cy + h / 2 }];
  }),
);
const HEIGHT = 2 * FLOW_MARGIN + (Math.max(...FLOW_NODES.map((n) => n.row)) + 1) * FLOW_ROW_HEIGHT;
const LABEL_GAP = 6;

function route(a, b) {
  if (a.col === b.col) return { points: [[a.cx, a.bottom], [b.cx, b.top]], label: [a.cx + LABEL_GAP, a.bottom + 14] };
  const toRight = b.cx > a.cx;
  if (a.row === b.row) {
    const x1 = toRight ? a.right : a.left;
    const x2 = toRight ? b.left : b.right;
    return { points: [[x1, a.cy], [x2, b.cy]], label: [(x1 + x2) / 2, a.cy - LABEL_GAP], center: true };
  }
  // Side branch back into a lower node: down its own column, then across into the target's side.
  const x2 = toRight ? b.left : b.right;
  return { points: [[a.cx, a.bottom], [a.cx, b.cy], [x2, b.cy]], label: [a.cx + LABEL_GAP, a.bottom + 14] };
}

function shape(n) {
  if (n.kind === K.DECISION) {
    const i = FLOW_DECISION_INSET;
    const pts = [
      [n.left + i, n.top], [n.right - i, n.top], [n.right, n.cy],
      [n.right - i, n.bottom], [n.left + i, n.bottom], [n.left, n.cy],
    ];
    return <polygon className="flow-shape flow-shape--decision" points={pts.map((p) => p.join(',')).join(' ')} />;
  }
  const rx = n.kind === K.TERMINAL ? n.h / 2 : 6;
  const cls = n.kind === K.OUTCOME ? 'flow-shape--outcome' : n.kind === K.TERMINAL ? 'flow-shape--terminal' : 'flow-shape--step';
  return <rect className={`flow-shape ${cls}`} x={n.left} y={n.top} width={FLOW_NODE_WIDTH} height={n.h} rx={rx} />;
}

// Recognition flow of a scan, drawn from content/scanFlow.js.
export default function ScanFlowchart() {
  return (
    <svg className="scan-flowchart" viewBox={`0 0 ${FLOW_WIDTH} ${HEIGHT}`} role="img" aria-label="Scan flowchart">
      <defs>
        <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth={FLOW_ARROW_SIZE} markerHeight={FLOW_ARROW_SIZE} orient="auto-start-reverse">
          <path className="flow-arrowhead" d="M0 0L10 5L0 10z" />
        </marker>
      </defs>
      {FLOW_EDGES.map((e) => {
        const r = route(box[e.from], box[e.to]);
        return (
          <g key={`${e.from}-${e.to}`}>
            <polyline className="flow-edge" points={r.points.map((p) => p.join(',')).join(' ')} markerEnd="url(#flow-arrow)" />
            {e.label && (
              <text className="flow-edge-label" x={r.label[0]} y={r.label[1]} textAnchor={r.center ? 'middle' : 'start'}>
                {e.label}
              </text>
            )}
          </g>
        );
      })}
      {FLOW_NODES.map((n0) => {
        const n = box[n0.id];
        const firstY = n.cy - ((n.lines.length - 1) * FLOW_LINE_HEIGHT) / 2;
        return (
          <g key={n.id} className={`flow-node flow-node--${n.kind.toLowerCase()}`}>
            {shape(n)}
            <text className="flow-text" textAnchor="middle" dominantBaseline="central">
              {n.lines.map((line, i) => (
                <tspan key={i} className={i === 0 ? 'flow-text-head' : undefined} x={n.cx} y={firstY + i * FLOW_LINE_HEIGHT}>
                  {line}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
