import { useEffect, useState } from 'react';

const KEYBOARD_THRESHOLD_PX = 100;

function isTextEditable(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type.toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'file', 'range', 'color'].includes(type);
  }
  return el.isContentEditable;
}

export function useKeyboardInset(): { keyboardOpen: boolean; keyboardHeight: number } {
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    const vv = window.visualViewport;
    let baselineHeight = window.innerHeight;

    const syncViewport = () => {
      if (!vv) return;
      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }
      const raw = Math.round(baselineHeight - vv.height - vv.offsetTop);
      const height = raw > KEYBOARD_THRESHOLD_PX ? raw : 0;
      setKeyboardHeight(height);
      root.style.setProperty('--keyboard-height', `${height}px`);
      root.dataset.keyboardOpen = height > 0 ? 'true' : 'false';
    };

    const scrollActiveIntoView = () => {
      const active = document.activeElement;
      if (!isTextEditable(active)) return;
      window.setTimeout(() => {
        active.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 140);
      window.setTimeout(() => {
        active.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 320);
    };

    const onFocusOut = () => {
      window.setTimeout(syncViewport, 120);
    };

    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('focusin', scrollActiveIntoView);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('focusin', scrollActiveIntoView);
      window.removeEventListener('focusout', onFocusOut);
      root.style.removeProperty('--keyboard-height');
      delete root.dataset.keyboardOpen;
    };
  }, []);

  return { keyboardOpen: keyboardHeight > 0, keyboardHeight };
}
