export function triggerPrintWithOrientation(orientation: 'portrait' | 'landscape') {
  const styleId = 'iqac-dynamic-page-orientation';
  let el = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = styleId;
    document.head.appendChild(el);
  }
  el.textContent = `@page { size: A4 ${orientation}; margin: 6mm; }`;
  setTimeout(() => {
    window.print();
  }, 60);
}
