import { DRIVE_CHANGE_DEBOUNCE_MS, OFFLINE_POLL_FALLBACK_MS } from '../../shared/constants/index.js';

// React to drive arrival/removal (helper event) or poll when the helper is unavailable.
export function createDriveMonitor({ helper, onChange }) {
  let timer = null;
  let poll = null;
  const trigger = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, DRIVE_CHANGE_DEBOUNCE_MS);
  };
  return {
    start() {
      helper.on('volumesChanged', trigger);
      helper.on('unavailable', () => {
        if (!poll) poll = setInterval(onChange, OFFLINE_POLL_FALLBACK_MS);
      });
      if (!helper.isAvailable()) poll = setInterval(onChange, OFFLINE_POLL_FALLBACK_MS);
    },
    stop() {
      clearTimeout(timer);
      clearInterval(poll);
    },
  };
}
