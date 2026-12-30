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
    let usingNativeIme = false;

    const applyHeight = (rawHeight: number) => {
      const height = rawHeight > KEYBOARD_THRESHOLD_PX ? rawHeight : 0;
      setKeyboardHeight(height);
      root.style.setProperty('--keyboard-height', `${height}px`);
      root.dataset.keyboardOpen = height > 0 ? 'true' : 'false';
      return height;
    };

    const scrollActiveIntoView = (delayA = 140, delayB = 320) => {
      const active = document.activeElement;
      if (!isTextEditable(active)) return;
      window.setTimeout(() => {
        active.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, delayA);
      window.setTimeout(() => {
        active.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, delayB);
    };

    const onNativeIme = (event: Event) => {
      usingNativeIme = true;
      const custom = event as CustomEvent<{ height?: number }>;
      const height = applyHeight(Math.round(Number(custom.detail?.height ?? 0)));
      if (height > 0) scrollActiveIntoView(80, 240);
    };

    const syncViewport = () => {
      if (usingNativeIme || !vv) return;
      if (window.innerHeight > baselineHeight) {
        baselineHeight = window.innerHeight;
      }
      const raw = Math.round(baselineHeight - vv.height - vv.offsetTop);
      applyHeight(raw);
    };

    const onFocusIn = () => scrollActiveIntoView(140, 320);
    const onFocusOut = () => {
      window.setTimeout(() => {
        if (!usingNativeIme) syncViewport();
      }, 120);
    };

    syncViewport();
    window.addEventListener('aeroKeyboardHeight', onNativeIme);
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('focusout', onFocusOut);

    return () => {
      window.removeEventListener('aeroKeyboardHeight', onNativeIme);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('focusout', onFocusOut);
      root.style.removeProperty('--keyboard-height');
      delete root.dataset.keyboardOpen;
    };
  }, []);

  return { keyboardOpen: keyboardHeight > 0, keyboardHeight };
}
