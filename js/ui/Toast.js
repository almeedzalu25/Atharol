let host = null;

/** Notifikasi singkat di sudut layar. kind: 'info' | 'ok' | 'error' */
export function toast(message, kind = 'info', ms = 3800) {
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.textContent = message;
  host.append(el);
  setTimeout(() => el.remove(), ms);
}
