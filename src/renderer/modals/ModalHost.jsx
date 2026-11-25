import { MODAL } from '../../shared/constants/index.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalConfirm from './ModalConfirm.jsx';
import ModalRemap from './ModalRemap.jsx';
import ModalExclusions from './ModalExclusions.jsx';
import ModalCueEncoding from './ModalCueEncoding.jsx';
import ModalTrackDetails from './ModalTrackDetails.jsx';
import ModalCoverViewer from './ModalCoverViewer.jsx';
import ModalPlaylistName from './ModalPlaylistName.jsx';
import ModalAddToPlaylist from './ModalAddToPlaylist.jsx';
import ModalChangeCover from './ModalChangeCover.jsx';
import ModalMoveToCategory from './ModalMoveToCategory.jsx';
import ModalCategoryName from './ModalCategoryName.jsx';
import ModalResetData from './ModalResetData.jsx';

const MODALS = Object.freeze({
  [MODAL.CONFIRM]: ModalConfirm,
  [MODAL.REMAP]: ModalRemap,
  [MODAL.EXCLUSIONS]: ModalExclusions,
  [MODAL.CUE_ENCODING]: ModalCueEncoding,
  [MODAL.TRACK_DETAILS]: ModalTrackDetails,
  [MODAL.COVER_VIEWER]: ModalCoverViewer,
  [MODAL.PLAYLIST_NAME]: ModalPlaylistName,
  [MODAL.ADD_TO_PLAYLIST]: ModalAddToPlaylist,
  [MODAL.CHANGE_COVER]: ModalChangeCover,
  [MODAL.MOVE_TO_CATEGORY]: ModalMoveToCategory,
  [MODAL.CATEGORY_NAME]: ModalCategoryName,
  [MODAL.RESET_DATA]: ModalResetData,
});

export default function ModalHost() {
  const modal = useUiStore((s) => s.modal);
  const close = useUiStore((s) => s.closeModal);
  if (!modal) return null;
  const M = MODALS[modal.type];
  return M ? <M {...modal.props} onClose={close} /> : null;
}
