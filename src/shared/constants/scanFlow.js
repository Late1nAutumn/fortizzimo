// Layout of the scan flowchart on the Scan Rules page (renderer/components/ScanFlowchart.jsx).

export const FLOW_NODE_KIND = Object.freeze({
  TERMINAL: 'TERMINAL',
  STEP: 'STEP',
  DECISION: 'DECISION',
  OUTCOME: 'OUTCOME',
});

// Column centres in SVG units; column 1 is the main path, 3 is the CUE lane.
export const FLOW_COL_X = Object.freeze([140, 450, 760, 1020]);
export const FLOW_ROW_HEIGHT = 104;
export const FLOW_NODE_WIDTH = 230;
export const FLOW_LINE_HEIGHT = 16;
export const FLOW_NODE_PAD_Y = 12;
export const FLOW_DECISION_INSET = 16;
export const FLOW_MARGIN = 24;
export const FLOW_WIDTH = 1160;
export const FLOW_ARROW_SIZE = 6;

// Tabs of the Scan Rules page.
export const SCAN_RULES_TAB = Object.freeze({
  RULES: 'RULES',
  FLOWCHART: 'FLOWCHART',
});
