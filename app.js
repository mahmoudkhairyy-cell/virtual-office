// app.js — نقطة التشغيل
import { createOffice, loadThree } from './office3d.js';
import { init } from './ui.js';

const isMobile = window.matchMedia('(max-width: 860px)').matches;
const weakDevice = false;

const container = document.getElementById('scene');
let api = null;

let office = null;
try {
  await loadThree();
  office = createOffice(container, {
  onPick(ud) {
    if (!api || !ud) return;
    if (ud.pickType === 'member') api.openPanel({ type: 'member', id: ud.id });
    else if (ud.pickType === 'dept') api.openPanel({ type: 'dept', id: ud.id });
    else if (ud.pickType === 'place') api.openPanel({ type: 'place', id: ud.id });
  },
  });
} catch (e) {
  office = null;
}

if (!office) {
  const fb = document.getElementById('sceneFallback');
  if (fb) fb.hidden = false;
  const chips = document.getElementById('navChips');
  if (chips) chips.style.display = 'none';
}

const startView = office && !isMobile ? '3d' : 'board';
api = init({ office, view: startView });

document.querySelectorAll('[data-goto-board]').forEach((b) => {
  b.addEventListener('click', () => api.setView('board'));
});

// للتشخيص السريع من الكونسول
window.__office = { api };
