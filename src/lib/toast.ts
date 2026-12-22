export interface ToastItem {
  id: number;
  text: string;
  kind: 'ok' | 'err';
}

let toasts: ToastItem[] = [];
let listeners: ((t: ToastItem[]) => void)[] = [];

function emit() {
  listeners.forEach((l) => l(toasts));
}

export function toast(text: string, kind: 'ok' | 'err' = 'ok') {
  const t: ToastItem = { id: Date.now() + Math.random(), text, kind };
  toasts = [...toasts, t];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emit();
  }, 3200);
}

export function subscribeToasts(fn: (t: ToastItem[]) => void): () => void {
  listeners.push(fn);
  fn(toasts);
  return () => {
    listeners = listeners.filter((l) => l !== fn);
  };
}