import { useState } from 'react';
import { CATEGORY_NAME_MAX } from '../../shared/constants/index.js';
import { categories, useCategoryStore } from '../stores/categoryStore.js';
import { useUiStore } from '../stores/uiStore.js';
import ModalFrame from './ModalFrame.jsx';

// mode: 'create' (under parentId, optionally assigning albums) | 'rename' (id).
export default function ModalCategoryName({ mode, id, parentId = null, name = '', assignAlbumIds = null, onClose }) {
  const toast = useUiStore((s) => s.toast);
  const toggle = useCategoryStore((s) => s.toggle);
  const [value, setValue] = useState(name);
  const [error, setError] = useState(null);
  const rename = mode === 'rename';

  async function submit(e) {
    e?.preventDefault();
    const n = value.trim();
    if (!n) return;
    try {
      if (rename) {
        await categories.rename(id, n);
      } else {
        const r = await categories.create(parentId, n);
        if (parentId != null) toggle(parentId, true);
        if (assignAlbumIds?.length) {
          const a = await categories.assign(assignAlbumIds, r.id);
          toast('info', `Moved ${a.assigned} album${a.assigned === 1 ? '' : 's'} to "${n}"`);
        }
      }
      onClose();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <ModalFrame
      title={rename ? 'Rename Category' : parentId != null ? 'New Subcategory' : 'New Category'}
      onClose={onClose}
      footer={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn--primary" disabled={!value.trim()} onClick={submit}>
            {rename ? 'Rename' : 'Create'}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="modal-field">
        <span>Name</span>
        <input autoFocus maxLength={CATEGORY_NAME_MAX} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Category name" />
      </form>
      {error && <div className="modal-error">{error}</div>}
    </ModalFrame>
  );
}
