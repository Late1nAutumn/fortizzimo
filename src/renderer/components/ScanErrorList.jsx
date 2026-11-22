import { MODAL, SCAN_ERROR_STAGE } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import ScanErrorRow from './ScanErrorRow.jsx';

const CUE_STAGES = new Set([SCAN_ERROR_STAGE.CUE_PARSE, SCAN_ERROR_STAGE.CUE_FILE_REF, SCAN_ERROR_STAGE.CUE_DUPLICATE]);

export default function ScanErrorList({ rows, libraryId }) {
  const openModal = useUiStore((s) => s.openModal);
  return rows.map((r, i) => (
    <ScanErrorRow
      key={`${r.rel_path}-${r.stage}-${i}`}
      row={r}
      onFixEncoding={
        CUE_STAGES.has(r.stage) && r.rel_path.toLowerCase().endsWith('.cue')
          ? () => openModal(MODAL.CUE_ENCODING, { libraryId, cueRelPath: r.rel_path })
          : null
      }
    />
  ));
}
