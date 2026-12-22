// Admin page › Send a gift: the unfinished gift, saved on this device so a sign-out or reload doesn't lose it.
const KEY = 'hm-admin-gift-draft';

export const loadDraft = () => {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    return d && typeof d === 'object' ? d : null;
  } catch {
    return null;
  }
};
export const saveDraft = (d) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private window: no draft */ } };
export const clearDraft = () => { try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ } };
