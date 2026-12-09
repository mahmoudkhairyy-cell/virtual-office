// ui.js — كل الواجهة: اللوحة، البطاقات، النوافذ، الإعدادات
import * as S from './store.js';
import { askEmployee } from './brain.js';

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

const GOAL_LABELS = {
  delivery: 'متابعة التسليم',
  team: 'تنظيم الفريق',
  sales: 'إدارة المبيعات',
};

let office = null;
let panelState = null;
let currentView = '3d';
let toastTimer = null;
let chipsOpen = false;
const runningMembers = new Map();

function isOwner() {
  return S.getState().settings.role !== 'team';
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 2600);
}

/* ---------------- النوافذ ---------------- */
function openModal(html, mount) {
  const root = $('#modalRoot');
  root.innerHTML = '<div class="modal">' + html + '</div>';
  root.classList.add('on');
  const modal = root.firstElementChild;
  $$('[data-close]', modal).forEach((b) => b.addEventListener('click', closeModal));
  if (mount) mount(modal);
  return modal;
}

function closeModal() {
  const root = $('#modalRoot');
  root.classList.remove('on');
  root.innerHTML = '';
}

/* ---------------- لوحة الجانب ---------------- */
function openPanel(state) {
  panelState = state;
  renderPanel();
  $('#panel').hidden = false;
  $('#scrim').hidden = false;
}

function closePanel() {
  panelState = null;
  $('#panel').hidden = true;
  $('#scrim').hidden = true;
}

function renderPanel() {
  if (!panelState) return;
  const body = $('#panelBody');
  if (panelState.type === 'member') body.innerHTML = memberCard(panelState.id);
  else if (panelState.type === 'dept') body.innerHTML = deptCard(panelState.id);
  else if (panelState.type === 'task') body.innerHTML = taskCard(panelState.id);
  else if (panelState.type === 'place') body.innerHTML = placeCard(panelState.id);
  else if (panelState.type === 'today') body.innerHTML = todayCard();
  body.scrollTop = 0;
}

/* ---------------- بطاقة الشخص ---------------- */
function kindBadge(m) {
  if (m.kind === 'owner') return '<span class="badge owner">المالك</span>';
  if (m.kind === 'ai') return '<span class="badge ai">موظف AI</span>';
  if (m.kind === 'demo') return '<span class="badge demo">تجريبي</span>';
  if (m.kind === 'assistant') return '<span class="badge assistant">مساعد AI — غير مربوط</span>';
  return '<span class="badge">موظف</span>';
}

function memberCard(id) {
  const s = S.getState();
  const m = s.members.find((x) => x.id === id);
  if (!m) return '<p class="empty">الشخص ده مش موجود.</p>';
  if (m.kind === 'ai') return aiMemberCard(m, s);
  const open = s.tasks.filter((t) => t.ownerId === m.id && t.status !== 'done');
  const done = s.tasks.filter((t) => t.ownerId === m.id && t.status === 'done');
  const av = S.availMeta(m.availability);
  const canEdit = isOwner();

  return `
    <div class="headRow">
      <div class="avBig" style="background:${esc(m.color || '#7aa2ff')}">${esc(S.initials(m.name))}</div>
      <div style="min-width:0">
        <h2>${esc(m.name)}</h2>
        <div class="panelSub">${esc(m.title || 'من غير مسمى')} · ${esc(S.deptName(m.deptId))}</div>
      </div>
    </div>
    <div>${kindBadge(m)} <span class="badge">${esc(av.label)}</span></div>
    <div class="section">
      <h3>حالة التوفر (بتتحدد يدوي)</h3>
      <div class="availRow">
        ${S.AVAILABILITIES.map((a) => `
          <button data-act="set-avail" data-id="${esc(m.id)}" data-value="${esc(a.id)}" class="${a.id === m.availability ? 'on' : ''}">
            <i style="background:${a.color}"></i>${esc(a.label)}
          </button>`).join('')}
      </div>
    </div>
    <div class="section">
      <h3>المسؤوليات</h3>
      <p style="font-size:13px;margin:0">${esc(m.responsibilities || 'مفيش مسؤوليات مكتوبة.')}</p>
    </div>
    <div class="section">
      <h3>المهام الحالية (${open.length})</h3>
      ${open.length ? open.map((t) => taskRow(t)).join('') : '<p class="empty">مفيش مهام مفتوحة.</p>'}
      ${done.length ? `<p class="empty">خلص ${done.length} مهمة قبل كده.</p>` : ''}
    </div>
    <div class="section">
      <h3>آخر تحديث</h3>
      <p style="font-size:13px;margin:0 0 6px">${esc(m.lastUpdate || 'لسه مفيش تحديث')}</p>
      ${canEdit ? `<button class="mini" data-act="edit-last-update" data-id="${esc(m.id)}">حدّث الكلام ده</button>` : ''}
    </div>
    <div class="btnRow">
      ${canEdit ? `<button class="btn small" data-act="add-task-for" data-id="${esc(m.id)}">+ مهمة ليه</button>` : ''}
      ${canEdit ? `<button class="btn sec small" data-act="edit-member" data-id="${esc(m.id)}">تعديل</button>` : ''}
      ${canEdit && m.kind !== 'owner' ? `<button class="btn danger small" data-act="delete-member" data-id="${esc(m.id)}">حذف</button>` : ''}
    </div>
  `;
}

const runningMembers = new Map();
const aiDrafts = {};

function runHTML(r) {
  const when = new Date(r.at).toLocaleString('ar-EG', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' });
  if (r.error) {
    return `<div class="aiRun bad">
      <div class="aiPrompt">${esc(r.prompt)}</div>
      <div class="aiResult">${esc(r.error)}</div>
      <div class="aiMeta">${esc(when)}</div>
    </div>`;
  }
  const secs = r.ms ? ' · ' + Math.max(1, Math.round(r.ms / 1000)) + 'ث' : '';
  return `<div class="aiRun">
    <div class="aiPrompt">${esc(r.prompt)}</div>
    <div class="aiResult">${esc(r.result)}</div>
    <div class="aiMeta">${esc(when)}${esc(secs)} <button class="mini" data-act="copy-run">انسخ</button></div>
  </div>`;
}

function aiMemberCard(m, s) {
  const runs = [];
  s.tasks.filter((t) => t.ownerId === m.id).forEach((t) => {
    (t.runs || []).forEach((r) => runs.push(r));
  });
  runs.sort((a, b) => b.at - a.at);
  const busy = runningMembers.has(m.id);
  const av = S.availMeta(m.availability);
  const draft = aiDrafts[m.id] || '';
  return `
    <div class="headRow">
      <div class="avBig" style="background:${esc(m.color || '#7aa2ff')}">${esc(S.initials(m.name))}</div>
      <div style="min-width:0">
        <h2>${esc(m.name)}</h2>
        <div class="panelSub">${esc(m.title || 'من غير مسمى')} · ${esc(S.deptName(m.deptId))}</div>
      </div>
    </div>
    <div>${kindBadge(m)} <span class="badge">${esc(av.label)}</span></div>
    <div class="section">
      <h3>مهمة جديدة</h3>
      <textarea id="aiPrompt" class="aiInput" rows="3" placeholder="اكتب المهمة…">${esc(draft)}</textarea>
      <div class="btnRow">
        <button class="btn" data-act="ai-run" data-id="${esc(m.id)}"${busy ? ' disabled' : ''}>${busy ? 'بيشتغل…' : 'شغّله'}</button>
        ${runs.length ? `<button class="btn sec small" data-act="ai-clear" data-id="${esc(m.id)}">امسح شغله</button>` : ''}
      </div>
      <p class="empty">${busy ? 'استنى لما يخلص ويرجعلك بالنتيجة.' : 'اكتب المهمة، وهو بيشتغل عليها ويرجعلك بالنتيجة هنا.'}</p>
    </div>
    <div class="section">
      <h3>شغله (${runs.length})</h3>
      ${runs.length ? runs.map(runHTML).join('') : '<p class="empty">لسه مفيش شغل. اكتب أول مهمة فوق.</p>'}
    </div>
    <div class="section">
      <h3>شغله الأساسي</h3>
      <p style="font-size:13px;margin:0">${esc(m.responsibilities || 'مفيش وصف.')}</p>
    </div>
  `;
}

async function runEmployee(memberId) {
  const s = S.getState();
  const m = s.members.find((x) => x.id === memberId);
  if (!m) return;
  if (runningMembers.has(memberId)) { toast('الموظف مشغول دلوقتي، استنى يخلص.'); return; }
  const ta = $('#aiPrompt');
  const prompt = ((ta ? ta.value : '') || aiDrafts[memberId] || '').trim();
  if (!prompt) { toast('اكتب المهمة الأول.'); return; }
  if (prompt.length > 1200) { toast('المهمة طويلة أوي، اختصرها شوية.'); return; }

  aiDrafts[memberId] = '';
  const history = [];
  s.tasks.filter((t) => t.ownerId === memberId).forEach((t) => {
    (t.runs || []).forEach((r) => { if (r.result) history.push({ at: r.at, prompt: r.prompt, result: r.result }); });
  });
  history.sort((a, b) => a.at - b.at);

  const task = S.addTask({ title: prompt, ownerId: memberId, status: 'doing', output: '' });
  runningMembers.set(memberId, task.id);
  S.commit((st) => {
    const mm = st.members.find((x) => x.id === memberId);
    if (mm) { mm.availability = 'busy'; mm.lastUpdate = 'شغال على: ' + prompt.slice(0, 60); }
  });
  toast('الموظف بيشتغل على المهمة…');

  const res = await askEmployee({ member: m, prompt, history: history.slice(-2) });
  runningMembers.delete(memberId);

  S.commit((st) => {
    const t = st.tasks.find((x) => x.id === task.id);
    const mm = st.members.find((x) => x.id === memberId);
    if (t) {
      t.runs = Array.isArray(t.runs) ? t.runs : [];
      t.runs.push(res.ok
        ? { at: Date.now(), prompt, result: res.text, ms: res.ms, model: res.model }
        : { at: Date.now(), prompt, error: res.message || 'حصلت مشكلة في الخدمة.' });
      t.status = res.ok ? 'done' : 'new';
      t.output = res.ok ? res.text.slice(0, 160) : '';
      t.updatedAt = Date.now();
    }
    if (mm) {
      mm.availability = 'free';
      mm.lastUpdate = res.ok ? 'خلص: ' + prompt.slice(0, 50) : 'محاولة ما نجحتش: ' + prompt.slice(0, 40);
    }
  });
  toast(res.ok ? 'الموظف خلّص المهمة.' : (res.message || 'مش قادر يشتغل دلوقتي.'));
}

function taskRow(t) {
  const st = S.statusMeta(t.status);
  const due = S.dueInfo(t.due);
  return `<div class="taskRow" data-act="open-task" data-id="${esc(t.id)}">
    <span class="st" style="background:${st.color}22;color:${st.color}">${esc(st.label)}</span>
    <span class="t">${esc(t.title)}</span>
    <small style="color:${due.cls === 'due-bad' ? '#ff9d9d' : '#8d97ab'}">${esc(due.label)}</small>
  </div>`;
}

/* ---------------- بطاقة القسم ---------------- */
function deptCard(id) {
  const s = S.getState();
  const d = s.departments.find((x) => x.id === id);
  if (!d) return '<p class="empty">القسم ده مش موجود.</p>';
  const team = s.members.filter((m) => m.deptId === d.id);
  const tasks = s.tasks.filter((t) => t.deptId === d.id && t.status !== 'done');
  return `
    <div class="headRow">
      <div class="avBig" style="background:${esc(d.color)}">${esc(S.initials(d.name))}</div>
      <div>
        <h2>${esc(d.name)}</h2>
        <div class="panelSub">قسم · ${team.length} شخص · ${tasks.length} مهمة مفتوحة</div>
      </div>
    </div>
    <div class="section">
      <h3>الفريق</h3>
      ${team.length ? team.map((m) => `
        <div class="taskRow" data-act="open-member" data-id="${esc(m.id)}">
          <span class="av" style="width:22px;height:22px;border-radius:50%;background:${esc(m.color)};display:grid;place-items:center;font-size:10px;font-weight:800;color:#0b0d12">${esc(S.initials(m.name))}</span>
          <span class="t">${esc(m.name)}</span>
          <small>${esc(S.availMeta(m.availability).label)}</small>
        </div>`).join('') : '<p class="empty">مفيش حد في القسم ده.</p>'}
    </div>
    <div class="section">
      <h3>شغل القسم</h3>
      ${tasks.length ? tasks.map((t) => taskRow(t)).join('') : '<p class="empty">مفيش مهام مفتوحة.</p>'}
    </div>
    ${isOwner() ? `<div class="btnRow">
      <button class="btn small" data-act="add-member-to" data-id="${esc(d.id)}">+ شخص للقسم</button>
      <button class="btn sec small" data-act="edit-dept" data-id="${esc(d.id)}">تعديل القسم</button>
    </div>` : ''}
  `;
}

/* ---------------- بطاقة المهمة ---------------- */
function taskCard(id) {
  const s = S.getState();
  const t = s.tasks.find((x) => x.id === id);
  if (!t) return '<p class="empty">المهمة دي مش موجودة.</p>';
  const st = S.statusMeta(t.status);
  const due = S.dueInfo(t.due);
  const owner = s.members.find((m) => m.id === t.ownerId);
  const handoffs = (t.handoffs || []).slice().reverse();
  return `
    <h2>${esc(t.title)}</h2>
    <div class="panelSub">${esc(t.project || 'من غير مشروع')} · ${esc(S.deptName(t.deptId))}</div>
    <div><span class="badge" style="color:${st.color};background:${st.color}22;border-color:${st.color}55">${esc(st.label)}</span>
      ${t.demo ? '<span class="badge demo">تجريبي</span>' : ''}</div>
    <div class="section">
      <div class="kv"><span>المسؤول</span><span>${owner ? esc(owner.name) : 'من غير مسؤول'}</span></div>
      <div class="kv"><span>الموعد</span><span style="color:${due.cls === 'due-bad' ? '#ff9d9d' : 'inherit'}">${esc(due.label)}</span></div>
      <div class="kv"><span>المخرج المطلوب</span><span>${esc(t.output || 'مش محدد')}</span></div>
    </div>
    <div class="section">
      <h3>النقل بين الحالات</h3>
      <div class="availRow">
        ${S.STATUSES.map((x) => `<button data-act="set-status" data-id="${esc(t.id)}" data-value="${x.id}" class="${x.id === t.status ? 'on' : ''}">${esc(x.label)}</button>`).join('')}
      </div>
    </div>
    <div class="section">
      <h3>سجل التسليم (${handoffs.length})</h3>
      ${handoffs.length ? `<div class="timeline">${handoffs.map((h) => `
        <div class="tlItem">
          <div class="who">${esc(S.memberName(h.fromId))} ← ${esc(S.memberName(h.toId))}</div>
          <div>اتسلّم: ${esc(h.delivered || '—')}</div>
          ${h.next ? `<div>الخطوة الجاية: ${esc(h.next)}</div>` : ''}
          <div class="when">${esc(new Date(h.at).toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</div>
        </div>`).join('')}</div>` : '<p class="empty">لسه مفيش تسليم مسجّل.</p>'}
    </div>
    ${isOwner() ? `<div class="btnRow">
      <button class="btn sec small" data-act="edit-task" data-id="${esc(t.id)}">تعديل المهمة</button>
      <button class="btn danger small" data-act="delete-task" data-id="${esc(t.id)}">حذف</button>
    </div>` : ''}
  `;
}

/* ---------------- بطاقة المكان ---------------- */
function placeCard(id) {
  const s = S.getState();
  if (id === 'board') {
    return `<h2>لوحة المهام</h2><div class="panelSub">كل شغل المقر في مكان واحد</div>
      <div class="btnRow"><button class="btn" data-act="go-board">افتح اللوحة الكاملة</button></div>
      <div class="section"><h3>المهام المفتوحة</h3>
      ${s.tasks.filter((t) => t.status !== 'done').map((t) => taskRow(t)).join('') || '<p class="empty">مفيش مهام مفتوحة.</p>'}</div>`;
  }
  if (id === 'meeting') {
    const review = s.tasks.filter((t) => t.status === 'review');
    return `<h2>غرفة الاجتماعات</h2>
      <div class="panelSub">مفيش تقويم مربوط، فمفيش اجتماعات بتظهر هنا.</div>
      <p style="font-size:13px;color:#8d97ab">التكامل مع التقويم معطّل لحد ما تربطه. اللي تقدر تعمله دلوقتي: تراجع المهام اللي مستنية قرار.</p>
      <div class="section"><h3>مستني مراجعة (${review.length})</h3>
      ${review.length ? review.map((t) => taskRow(t)).join('') : '<p class="empty">مفيش حاجة مستنية مراجعة.</p>'}</div>`;
  }
  const team = s.members.length;
  return `<h2>الاستقبال</h2>
    <div class="panelSub">مدخل المقر</div>
    <div class="kv"><span>الناس</span><span>${team}</span></div>
    <div class="kv"><span>الأقسام</span><span>${s.departments.length}</span></div>
    <div class="kv"><span>مهام مفتوحة</span><span>${s.tasks.filter((t) => t.status !== 'done').length}</span></div>
    <div class="btnRow"><button class="btn" data-act="add-task">+ مهمة جديدة</button></div>`;
}

/* ---------------- لوحة اليوم ---------------- */
function todayCard() {
  const b = S.todayBuckets();
  const group = (title, list, cls) => `
    <div class="section">
      <h3>${title} (${list.length})</h3>
      ${list.length ? list.map((t) => taskRow(t)).join('') : '<p class="empty">مفيش حاجة هنا.</p>'}
    </div>`;
  return `<h2>لوحة اليوم</h2><div class="panelSub">المتأخر، المطلوب النهاردة، والمستني قرارك</div>
    ${group('متأخر', b.overdue)}
    ${group('المطلوب النهاردة', b.dueToday)}
    ${group('مستني قرار المالك', b.waiting)}
    ${b.noDate.length ? group('من غير موعد', b.noDate) : ''}`;
}

/* ---------------- العرض الكبير ---------------- */
function renderTopbar() {
  const s = S.getState();
  $('#officeName').textContent = s.settings.officeName || 'مقر';
  $('#officeField').textContent = s.settings.field || '';
  const b = S.todayBuckets();
  $('#todayCount').textContent = String(b.overdue.length + b.dueToday.length + b.waiting.length);
  $('#btnSettings').disabled = !isOwner();
  $$('#roleSwitch button').forEach((btn) => btn.classList.toggle('on', btn.dataset.role === s.settings.role));

  const banner = $('#demoBanner');
  const hasDemo = S.hasDemoData();
  banner.hidden = !hasDemo || s.settings.bannerHidden;
}

function renderChips() {
  const s = S.getState();
  const chips = [
    `<button data-act="focus" data-id="reception"><span class="dot" style="background:#ff8a2b"></span>استقبال</button>`,
    ...s.departments.map((d) => `<button data-act="focus" data-id="${esc(d.id)}"><span class="dot" style="background:${esc(d.color)}"></span>${esc(d.name)}</button>`),
    `<button data-act="focus" data-id="meeting"><span class="dot" style="background:#7aa2ff"></span>غرفة الاجتماعات</button>`,
    `<button data-act="focus" data-id="board"><span class="dot" style="background:#c084fc"></span>لوحة المهام</button>`,
    `<button data-act="reset-camera"><span class="dot" style="background:#8d97ab"></span>الكل</button>`,
  ];
  $('#navChips').innerHTML = chips.join('');
  const countEl = $('#chipsCount');
  if (countEl) countEl.textContent = String(s.departments.length);
}

function renderLegend() {
  const s = S.getState();
  $('#legend').innerHTML = s.departments
    .map((d) => `<span><i style="background:${esc(d.color)}"></i>${esc(d.name)}</span>`)
    .join('');
}

function renderBoard() {
  const s = S.getState();
  $('#board').innerHTML = S.STATUSES.map((st) => {
    const list = s.tasks.filter((t) => t.status === st.id);
    return `<div class="col">
      <div class="colHead">
        <span class="bar" style="background:${st.color}"></span>
        <h3>${esc(st.label)}</h3>
        <span class="count">${list.length}</span>
      </div>
      ${list.map((t) => boardTask(t, st)).join('') || '<p class="empty">مفيش حاجة هنا.</p>'}
    </div>`;
  }).join('');
}

function boardTask(t, st) {
  const due = S.dueInfo(t.due);
  const owner = S.getState().members.find((m) => m.id === t.ownerId);
  const next = {
    new: [['doing', 'ابدأ']],
    doing: [['review', 'للمراجعة']],
    review: [['done', 'اعتماد'], ['doing', 'رجّع للتنفيذ']],
    done: [['doing', 'رجّع للتنفيذ']],
  }[t.status] || [];
  return `<div class="taskCard" data-act="open-task" data-id="${esc(t.id)}">
    <h4>${esc(t.title)}</h4>
    <div class="meta">
      ${owner ? `<span class="tag owner">${esc(owner.name)}</span>` : ''}
      <span class="tag ${due.cls}">${esc(due.label)}</span>
      ${t.demo ? '<span class="tag">تجريبي</span>' : ''}
    </div>
    <div class="cardActions">
      ${next.map(([status, label]) => `<button class="mini accent" data-act="set-status" data-id="${esc(t.id)}" data-value="${status}">${esc(label)}</button>`).join('')}
    </div>
  </div>`;
}

function renderTodayStrip() {
  const b = S.todayBuckets();
  const card = (cls, title, list) => `<div class="todayCard ${cls}">
    <h4>${title} <span class="num">${list.length}</span></h4>
    <ul>${list.slice(0, 4).map((t) => `<li><b>${esc(t.title)}</b></li>`).join('') || '<li>مفيش حاجة</li>'}</ul>
  </div>`;
  $('#todayStrip').innerHTML =
    card('over', 'متأخر', b.overdue) + card('today', 'مطلوب النهاردة', b.dueToday) + card('wait', 'مستني قرارك', b.waiting);
}

function renderTeamStrip() {
  const s = S.getState();
  $('#teamStrip').innerHTML = s.members.map((m) => {
    const open = s.tasks.filter((t) => t.ownerId === m.id && t.status !== 'done').length;
    const av = S.availMeta(m.availability);
    return `<button class="teamChip" data-act="open-member" data-id="${esc(m.id)}">
      <span class="av" style="background:${esc(m.color)}">${esc(S.initials(m.name))}</span>
      <span>${esc(m.name)}</span>
      <small>${esc(av.label)} · ${open}</small>
    </button>`;
  }).join('') + `<button class="teamChip" data-act="add-member"><span class="av" style="background:#2a3140;color:#e9edf6">+</span><span>أضف عضو</span></button>`;
}

function renderLeads() {
  const s = S.getState();
  const show = (s.settings.goals || []).includes('sales');
  $('#leadsSection').hidden = !show;
  if (!show) return;
  $('#leadsList').innerHTML = s.leads.map((l) => `
    <div class="leadCard" data-act="edit-lead" data-id="${esc(l.id)}" style="cursor:pointer">
      <h4>${esc(l.name)} ${l.demo ? '<span class="badge demo">تجريبي</span>' : ''}</h4>
      <div class="meta">المرحلة: ${esc(l.stage)} · آخر تواصل: ${esc(S.fmtDate(l.lastContact))}</div>
      <div class="next">التالي: ${esc(l.nextAction || 'مش محدد')} ${l.nextDate ? '(' + esc(S.fmtDate(l.nextDate)) + ')' : ''}</div>
    </div>`).join('') || '<p class="empty">مفيش عملاء مسجّلين.</p>';
}

function renderAll() {
  renderTopbar();
  renderChips();
  renderLegend();
  renderBoard();
  renderTodayStrip();
  renderTeamStrip();
  renderLeads();
  if (panelState) renderPanel();
  if (office) office.setState(S.getState());
}

/* ---------------- نماذج ---------------- */
function memberFormHTML(m) {
  const s = S.getState();
  const isNew = !m;
  const data = m || { name: '', title: '', deptId: s.departments[0] ? s.departments[0].id : '', responsibilities: '', kind: 'employee', color: '#7aa2ff' };
  return `<form data-form="member" data-id="${esc(m ? m.id : '')}">
    <div class="modalHead"><h2>${isNew ? 'عضو جديد' : 'تعديل عضو'}</h2><button type="button" class="xBtn" data-close>×</button></div>
    <label class="field"><span>الاسم</span><input name="name" required value="${esc(data.name)}" placeholder="اكتب اسم الشخص"></label>
    <div class="grid2">
      <label class="field"><span>المسمى</span><input name="title" value="${esc(data.title)}" placeholder="مثال: مسؤول تشغيل"></label>
      <label class="field"><span>القسم</span><select name="deptId">${s.departments.map((d) => `<option value="${esc(d.id)}" ${d.id === data.deptId ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>المسؤوليات</span><textarea name="responsibilities" placeholder="بيعمل إيه بالظبط؟">${esc(data.responsibilities)}</textarea></label>
    <div class="grid2">
      <label class="field"><span>النوع</span><select name="kind">
        <option value="employee" ${data.kind === 'employee' ? 'selected' : ''}>موظف (شخص حقيقي)</option>
        <option value="demo" ${data.kind === 'demo' ? 'selected' : ''}>شخصية تجريبية للعرض</option>
        <option value="assistant" ${data.kind === 'assistant' ? 'selected' : ''}>مساعد AI (غير مربوط)</option>
      </select></label>
      <label class="field"><span>اللون</span><input type="color" name="color" value="${esc(data.color || '#7aa2ff')}"></label>
    </div>
    <p class="hintText">الحسابات الحقيقية مش مفعّلة لسه: كل عضو هنا سجل على الجهاز ده. المساعد الذكي مش مربوط، فمش بينفذ أي حاجة.</p>
    <div class="btnRow"><button class="btn" type="submit">${isNew ? 'أضف' : 'احفظ'}</button><button class="btn sec" type="button" data-close>إلغاء</button></div>
  </form>`;
}

function taskFormHTML(t, presetOwner) {
  const s = S.getState();
  const isNew = !t;
  const data = t || { title: '', project: '', ownerId: presetOwner || (s.members[0] ? s.members[0].id : ''), due: S.todayISO(), status: 'new', output: '' };
  return `<form data-form="task" data-id="${esc(t ? t.id : '')}">
    <div class="modalHead"><h2>${isNew ? 'مهمة جديدة' : 'تعديل مهمة'}</h2><button type="button" class="xBtn" data-close>×</button></div>
    <label class="field"><span>عنوان المهمة</span><input name="title" required value="${esc(data.title)}" placeholder="المهمة المطلوبة"></label>
    <div class="grid2">
      <label class="field"><span>المشروع</span><input name="project" value="${esc(data.project)}" placeholder="اسم المشروع"></label>
      <label class="field"><span>الموعد</span><input type="date" name="due" value="${esc(data.due || '')}"></label>
    </div>
    <div class="grid2">
      <label class="field"><span>المسؤول (واحد بس)</span><select name="ownerId">${s.members.map((m) => `<option value="${esc(m.id)}" ${m.id === data.ownerId ? 'selected' : ''}>${esc(m.name)} — ${esc(S.deptName(m.deptId))}</option>`).join('')}</select></label>
      <label class="field"><span>الحالة</span><select name="status">${S.STATUSES.map((x) => `<option value="${x.id}" ${x.id === data.status ? 'selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
    </div>
    <label class="field"><span>المخرج المطلوب</span><input name="output" value="${esc(data.output)}" placeholder="إيه اللي المفروض يتسلّم؟"></label>
    <div class="btnRow"><button class="btn" type="submit">${isNew ? 'أضف المهمة' : 'احفظ'}</button><button class="btn sec" type="button" data-close>إلغاء</button></div>
  </form>`;
}

function handoffFormHTML(t, status) {
  const s = S.getState();
  const st = S.statusMeta(status);
  return `<form data-form="handoff" data-id="${esc(t.id)}" data-value="${esc(status)}">
    <div class="modalHead"><h2>نقل المهمة: ${esc(st.label)}</h2><button type="button" class="xBtn" data-close>×</button></div>
    <p class="hintText" style="font-size:12px">«${esc(t.title)}» — نسجّل مين سلّم إيه ومين عليه الخطوة الجاية.</p>
    <label class="field"><span>إيه اللي اتسلّم</span><textarea name="delivered" placeholder="${esc(t.output || t.title)}"></textarea></label>
    <label class="field"><span>مين عليه الخطوة الجاية</span><select name="nextOwnerId">${s.members.map((m) => `<option value="${esc(m.id)}" ${m.id === t.ownerId ? 'selected' : ''}>${esc(m.name)} — ${esc(S.deptName(m.deptId))}</option>`).join('')}</select></label>
    <label class="field"><span>الخطوة الجاية</span><input name="next" value="${status === 'review' ? 'مراجعة المخرج واعتماده' : status === 'done' ? 'خلص واتعتمد' : ''}" placeholder="المطلوب بعد كده"></label>
    <div class="btnRow"><button class="btn" type="submit">سجّل النقل</button><button class="btn sec" type="button" data-close>إلغاء</button></div>
  </form>`;
}

function leadFormHTML(l) {
  const isNew = !l;
  const data = l || { name: '', stage: S.LEAD_STAGES[0], lastContact: S.todayISO(), nextAction: '', nextDate: '' };
  return `<form data-form="lead" data-id="${esc(l ? l.id : '')}">
    <div class="modalHead"><h2>${isNew ? 'عميل محتمل جديد' : 'تعديل العميل'}</h2><button type="button" class="xBtn" data-close>×</button></div>
    <label class="field"><span>الاسم</span><input name="name" required value="${esc(data.name)}"></label>
    <div class="grid2">
      <label class="field"><span>المرحلة</span><select name="stage">${S.LEAD_STAGES.map((x) => `<option value="${esc(x)}" ${x === data.stage ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>
      <label class="field"><span>آخر تواصل</span><input type="date" name="lastContact" value="${esc(data.lastContact || '')}"></label>
    </div>
    <div class="grid2">
      <label class="field"><span>الإجراء التالي</span><input name="nextAction" value="${esc(data.nextAction)}" placeholder="مثال: متابعة العرض"></label>
      <label class="field"><span>ميعاد الإجراء</span><input type="date" name="nextDate" value="${esc(data.nextDate || '')}"></label>
    </div>
    <div class="btnRow"><button class="btn" type="submit">${isNew ? 'أضف' : 'احفظ'}</button><button class="btn sec" type="button" data-close>إلغاء</button>${!isNew ? `<button class="btn danger" type="button" data-act="delete-lead" data-id="${esc(l.id)}">حذف</button>` : ''}</div>
  </form>`;
}

/* ---------------- الإعدادات ---------------- */
let settingsTab = 'office';

function settingsHTML() {
  const s = S.getState();
  const tabs = [
    ['office', 'المقر'],
    ['depts', 'الأقسام'],
    ['team', 'الفريق'],
    ['intg', 'التكاملات'],
    ['data', 'البيانات'],
  ];
  let body = '';
  if (settingsTab === 'office') {
    body = `<form data-form="office">
      <label class="field"><span>اسم المقر / الشركة</span><input name="officeName" value="${esc(s.settings.officeName)}"></label>
      <label class="field"><span>المجال والخدمات</span><input name="field" value="${esc(s.settings.field)}"></label>
      <label class="field"><span>اسمك</span><input name="ownerName" value="${esc(s.settings.ownerName)}"></label>
      <div class="field"><span>أهم أهداف المقر</span>
        ${Object.keys(GOAL_LABELS).map((g) => `<label style="display:flex;gap:8px;align-items:center;font-size:13px;padding:3px 0">
          <input type="checkbox" name="goal" value="${g}" ${(s.settings.goals || []).includes(g) ? 'checked' : ''} style="width:auto">${esc(GOAL_LABELS[g])}
        </label>`).join('')}
      </div>
      <p class="hintText">لو شلت هدف «إدارة المبيعات» قسم العملاء المحتملين بيختفي من اللوحة.</p>
      <div class="btnRow"><button class="btn" type="submit">احفظ</button></div>
    </form>`;
  } else if (settingsTab === 'depts') {
    body = `<div>
      ${s.departments.map((d) => `<div class="listRow">
        <span style="width:10px;height:10px;border-radius:50%;background:${esc(d.color)}"></span>
        <span class="grow">${esc(d.name)} ${d.demo ? '<small>· تجريبي</small>' : ''}</span>
        <button class="mini" data-act="edit-dept" data-id="${esc(d.id)}">تعديل</button>
        <button class="mini" data-act="delete-dept" data-id="${esc(d.id)}">حذف</button>
      </div>`).join('')}
      <form data-form="dept" style="margin-top:12px">
        <div class="grid2">
          <label class="field"><span>قسم جديد</span><input name="name" required placeholder="اسم القسم"></label>
          <label class="field"><span>اللون</span><input type="color" name="color" value="#7aa2ff"></label>
        </div>
        <button class="btn" type="submit">أضف قسم</button>
      </form>
    </div>`;
  } else if (settingsTab === 'team') {
    body = `<div>
      ${s.members.map((m) => `<div class="listRow">
        <span style="width:22px;height:22px;border-radius:50%;background:${esc(m.color)};display:grid;place-items:center;font-size:10px;font-weight:800;color:#0b0d12">${esc(S.initials(m.name))}</span>
        <span class="grow">${esc(m.name)} <small>· ${esc(S.deptName(m.deptId))}</small></span>
        <button class="mini" data-act="edit-member" data-id="${esc(m.id)}">تعديل</button>
        ${m.kind === 'owner' ? '' : `<button class="mini" data-act="delete-member" data-id="${esc(m.id)}">حذف</button>`}
      </div>`).join('')}
      <div class="btnRow"><button class="btn" data-act="add-member">+ عضو جديد</button></div>
      <p class="hintText">الحسابات الحقيقية والتسجيل مش مفعّلين لسه. اللي بيميز الموظف الحقيقي عن الشخصية التجريبية إن الوسم بيبان على البطاقة.</p>
    </div>`;
  } else if (settingsTab === 'intg') {
    const items = [
      ['تقويم Google', 'مواعيد الاجتماعات والتسليمات'],
      ['CRM', 'عملاء ومبيعات من نظام تاني'],
      ['واتساب', 'رسائل للفريق أو العملاء'],
      ['البريد الإلكتروني', 'إشعارات وتسليمات'],
      ['إدارة مهام (Notion / Linear)', 'مزامنة المهام'],
    ];
    body = `<div>${items.map(([t, d]) => `<div class="intg">
      <div class="grow"><h4>${esc(t)}</h4><p>${esc(d)}</p></div>
      <button class="btn small" disabled>غير مربوط</button>
    </div>`).join('')}
    <p class="hintText">التكاملات دي معطّلة عن قصد. التطبيق مش بيبعت رسائل ولا بيغيّر بيانات برة من غير موافقة صريحة منك.</p></div>`;
  } else {
    body = `<div>
      <p style="font-size:13px">البيانات محفوظة على الجهاز ده (localStorage). نزّل نسخة احتياطية لو عايز تنقلها لجهاز تاني.</p>
      <div class="btnRow">
        <button class="btn sec" data-act="export">نزّل نسخة (JSON)</button>
        <button class="btn sec" data-act="import">استورد نسخة</button>
      </div>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
      <hr style="border-color:#252c39;margin:16px 0">
      <div class="btnRow">
        <button class="btn danger" data-act="clear-demo">احذف البيانات التجريبية</button>
        <button class="btn sec" data-act="reset-demo">رجّع البيانات التجريبية</button>
      </div>
      <p class="hintText">«احذف البيانات التجريبية» بيمسح كل حاجة معلّمة تجريبي ويسيب اللي انت ضفته.</p>
    </div>`;
  }
  return `<div class="modalHead"><h2>الإعدادات</h2><button type="button" class="xBtn" data-close>×</button></div>
    <div class="tabs">${tabs.map(([id, label]) => `<button data-act="settings-tab" data-id="${id}" class="${settingsTab === id ? 'on' : ''}">${esc(label)}</button>`).join('')}</div>
    <div id="settingsBody">${body}</div>`;
}

function openSettings(tab) {
  if (!isOwner()) { toast('الإعدادات للمالك بس.'); return; }
  settingsTab = tab || settingsTab;
  openModal(settingsHTML());
}

/* ---------------- النماذج: الحفظ ---------------- */
function handleSubmit(form) {
  const kind = form.dataset.form;
  const id = form.dataset.id;
  const fd = new FormData(form);
  const val = (k) => (fd.get(k) || '').toString().trim();

  if (kind === 'member') {
    const payload = {
      name: val('name'),
      title: val('title'),
      deptId: val('deptId'),
      responsibilities: val('responsibilities'),
      kind: val('kind'),
      color: val('color'),
    };
    if (!payload.name) return;
    if (id) {
      S.updateMember(id, payload);
      toast('اتحفظت بيانات العضو');
      if (panelState && panelState.type === 'member' && panelState.id === id) renderPanel();
    } else {
      const m = S.addMember(payload);
      toast('العضو اتضاف');
      openPanel({ type: 'member', id: m.id });
    }
    closeModal();
    return;
  }

  if (kind === 'task') {
    const payload = {
      title: val('title'),
      project: val('project'),
      ownerId: val('ownerId'),
      due: val('due'),
      status: val('status'),
      output: val('output'),
    };
    if (!payload.title) return;
    if (id) {
      S.updateTask(id, payload);
      toast('اتحفظت المهمة');
    } else {
      const t = S.addTask(payload);
      toast('المهمة اتضافت');
      openPanel({ type: 'task', id: t.id });
    }
    closeModal();
    return;
  }

  if (kind === 'handoff') {
    const status = form.dataset.value;
    S.moveTask(id, status, {
      delivered: val('delivered'),
      next: val('next'),
      nextOwnerId: val('nextOwnerId'),
    });
    closeModal();
    toast('اتنقلت لـ«' + S.statusLabel(status) + '» واتسجّل التسليم');
    if (panelState && panelState.type === 'task') renderPanel();
    return;
  }

  if (kind === 'lead') {
    const payload = {
      name: val('name'),
      stage: val('stage'),
      lastContact: val('lastContact'),
      nextAction: val('nextAction'),
      nextDate: val('nextDate'),
    };
    if (!payload.name) return;
    if (id) S.updateLead(id, payload); else S.addLead(payload);
    closeModal();
    toast('اتحفظ');
    return;
  }

  if (kind === 'dept') {
    if (!val('name')) return;
    S.addDept({ name: val('name'), color: val('color') });
    toast('القسم اتضاف');
    openSettings('depts');
    return;
  }

  if (kind === 'office') {
    const goals = fd.getAll('goal').map((g) => g.toString());
    S.commit((s) => {
      s.settings.officeName = val('officeName') || 'مقر';
      s.settings.field = val('field');
      s.settings.ownerName = val('ownerName') || 'أنت';
      s.settings.goals = goals;
    });
    const owner = S.getState().members.find((m) => m.kind === 'owner');
    if (owner) S.updateMember(owner.id, { name: S.getState().settings.ownerName });
    toast('اتحفظت إعدادات المقر');
    closeModal();
  }
}

/* ---------------- أفعال ---------------- */
function handleAction(act, id, el) {
  const s = S.getState();
  switch (act) {
    case 'open-member': openPanel({ type: 'member', id }); break;
    case 'open-dept': openPanel({ type: 'dept', id }); break;
    case 'open-task': openPanel({ type: 'task', id }); break;
    case 'open-place': openPanel({ type: 'place', id }); break;
    case 'open-today': openPanel({ type: 'today' }); break;
    case 'focus': {
      setChipsOpen(false);
      if (office) office.focus(id);
      if (id === 'board') { openPanel({ type: 'place', id: 'board' }); }
      else if (id === 'meeting' || id === 'reception') openPanel({ type: 'place', id });
      else openPanel({ type: 'dept', id });
      break;
    }
    case 'reset-camera': if (office) office.reset(); break;
    case 'go-board': setView('board'); closePanel(); break;
    case 'add-task': if (isOwner()) openModal(taskFormHTML(null)); break;
    case 'add-task-for': if (isOwner()) openModal(taskFormHTML(null, id)); break;
    case 'edit-task': {
      const t = s.tasks.find((x) => x.id === id);
      if (t && isOwner()) openModal(taskFormHTML(t));
      break;
    }
    case 'delete-task': {
      if (!isOwner()) return;
      const t = s.tasks.find((x) => x.id === id);
      if (t && confirm('تحذف المهمة «' + t.title + '»؟')) {
        S.removeTask(id);
        if (panelState && panelState.type === 'task') closePanel();
        toast('المهمة اتحذفت');
      }
      break;
    }
    case 'set-status': {
      const status = el.dataset.value;
      const t = s.tasks.find((x) => x.id === id);
      if (!t || t.status === status) return;
      if (status === 'review' || status === 'done') openModal(handoffFormHTML(t, status));
      else S.moveTask(id, status, {});
      break;
    }
    case 'set-avail': {
      const value = el.dataset.value;
      S.updateMember(id, { availability: value, lastUpdate: 'الحالة اتغيّرت: ' + S.availMeta(value).label });
      break;
    }
    case 'ai-run': {
      runEmployee(id);
      break;
    }
    case 'ai-clear': {
      if (!isOwner()) return;
      if (!confirm('تحذف كل شغل الموظف ده؟')) return;
      S.getState().tasks.filter((t) => t.ownerId === id).map((t) => t.id).forEach((tid) => S.removeTask(tid));
      toast('شغله اتمسح');
      break;
    }
    case 'copy-run': {
      const box = el.closest('.aiRun');
      const txt = box ? (box.querySelector('.aiResult') || {}).textContent || '' : '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(() => toast('اتنسخ')).catch(() => toast('مش قادر أنسخ، حدد النص بإيدك.'));
      } else {
        toast('مش قادر أنسخ، حدد النص بإيدك.');
      }
      break;
    }
    case 'edit-last-update': {
      const m = s.members.find((x) => x.id === id);
      if (!m) return;
      openModal(`<form data-form="lastupdate" data-id="${esc(m.id)}">
        <div class="modalHead"><h2>آخر تحديث — ${esc(m.name)}</h2><button type="button" class="xBtn" data-close>×</button></div>
        <label class="field"><span>الكلام</span><textarea name="text">${esc(m.lastUpdate || '')}</textarea></label>
        <div class="btnRow"><button class="btn" type="submit">احفظ</button><button class="btn sec" type="button" data-close>إلغاء</button></div>
      </form>`, (modal) => {
        const f = $('form', modal);
        f.addEventListener('submit', (e) => {
          e.preventDefault();
          S.updateMember(m.id, { lastUpdate: new FormData(f).get('text').toString().trim() || 'لسه مفيش تحديث' });
          closeModal();
          toast('اتحدّث');
        });
      });
      break;
    }
    case 'add-member': if (isOwner()) openModal(memberFormHTML(null)); break;
    case 'add-member-to': {
      if (!isOwner()) return;
      openModal(memberFormHTML(null), (modal) => {
        const sel = $('select[name=deptId]', modal);
        if (sel) sel.value = id;
      });
      break;
    }
    case 'edit-member': {
      const m = s.members.find((x) => x.id === id);
      if (m && isOwner()) openModal(memberFormHTML(m));
      break;
    }
    case 'delete-member': {
      if (!isOwner()) return;
      const m = s.members.find((x) => x.id === id);
      if (m && m.kind !== 'owner' && confirm('تحذف «' + m.name + '»؟ مهامه هتتنقل لأول شخص في القائمة.')) {
        S.removeMember(id);
        if (panelState && panelState.type === 'member' && panelState.id === id) closePanel();
        toast('اتحذف');
      }
      break;
    }
    case 'edit-dept': {
      const d = s.departments.find((x) => x.id === id);
      if (!d || !isOwner()) return;
      openModal(`<form data-form="deptedit" data-id="${esc(d.id)}">
        <div class="modalHead"><h2>تعديل قسم</h2><button type="button" class="xBtn" data-close>×</button></div>
        <label class="field"><span>اسم القسم</span><input name="name" required value="${esc(d.name)}"></label>
        <label class="field"><span>اللون</span><input type="color" name="color" value="${esc(d.color)}"></label>
        <div class="btnRow"><button class="btn" type="submit">احفظ</button><button class="btn sec" type="button" data-close>إلغاء</button></div>
      </form>`, (modal) => {
        $('form', modal).addEventListener('submit', (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          S.updateDept(d.id, { name: (fd.get('name') || '').toString().trim() || d.name, color: (fd.get('color') || d.color).toString() });
          closeModal();
          if (settingsTab === 'depts') openSettings('depts');
          toast('اتحفظ القسم');
        });
      });
      break;
    }
    case 'delete-dept': {
      if (!isOwner()) return;
      const d = s.departments.find((x) => x.id === id);
      if (d && confirm('تحذف قسم «' + d.name + '»؟ اللي فيه هيتنقل لأول قسم.')) {
        S.removeDept(id);
        openSettings('depts');
        toast('اتحذف القسم');
      }
      break;
    }
    case 'settings-tab': settingsTab = id; openSettings(id); break;
    case 'open-settings': openSettings(); break;
    case 'add-lead': if (isOwner()) openModal(leadFormHTML(null)); break;
    case 'edit-lead': {
      const l = s.leads.find((x) => x.id === id);
      if (l && isOwner()) openModal(leadFormHTML(l));
      break;
    }
    case 'delete-lead': {
      if (!isOwner()) return;
      S.removeLead(id);
      closeModal();
      toast('اتحذف العميل');
      break;
    }
    case 'export': {
      const blob = new Blob([S.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'virtual-office-backup.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 3000);
      toast('النسخة نزلت');
      break;
    }
    case 'import': {
      const input = $('#importFile');
      if (input) input.click();
      break;
    }
    case 'clear-demo': {
      if (!isOwner()) return;
      if (!confirm('تحذف كل البيانات التجريبية؟ اللي انت ضفته بيفضل.')) return;
      S.clearDemoData();
      closeModal();
      toast('البيانات التجريبية اتحذفت');
      break;
    }
    case 'reset-demo': {
      if (!isOwner()) return;
      if (!confirm('ترجّع البيانات التجريبية؟ ده بيستبدل البيانات الحالية.')) return;
      S.resetToDemo();
      closeModal();
      toast('رجعت البيانات التجريبية');
      break;
    }
    default: break;
  }
}

/* ---------------- شريط التنقل على الموبايل ---------------- */
function setChipsOpen(v) {
  chipsOpen = !!v;
  document.body.classList.toggle('chips-open', chipsOpen);
  const btn = $('#chipsToggle');
  if (btn) btn.setAttribute('aria-expanded', chipsOpen ? 'true' : 'false');
}

/* ---------------- التبديل بين العروض ---------------- */
function setView(view) {
  currentView = view;
  $('#view3d').hidden = view !== '3d';
  $('#viewBoard').hidden = view !== 'board';
  $$('#viewTabs button').forEach((b) => b.classList.toggle('on', b.dataset.view === view));
  setChipsOpen(false);
  if (view === '3d' && office) {
    office.resize();
    office.setState(S.getState());
  }
}

/* ---------------- التشغيل ---------------- */
export function init(opts) {
  office = opts && opts.office ? opts.office : null;

  $('#viewTabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset.view) setView(b.dataset.view);
  });

  const chipsBtn = $('#chipsToggle');
  if (chipsBtn) chipsBtn.addEventListener('click', () => setChipsOpen(!chipsOpen));
  const chipsScrim = $('#chipsScrim');
  if (chipsScrim) chipsScrim.addEventListener('click', () => setChipsOpen(false));

  $('#btnToday').addEventListener('click', () => openPanel({ type: 'today' }));
  $('#btnSettings').addEventListener('click', () => openSettings());
  $('#roleSwitch').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    S.commit((s) => { s.settings.role = b.dataset.role; });
    if (b.dataset.role === 'team' && panelState) { /* keep panel */ }
    toast(b.dataset.role === 'team' ? 'وضع الفريق: الإعدادات والأشخاص مقفولين' : 'وضع المالك');
  });

  $('#panelClose').addEventListener('click', closePanel);
  $('#scrim').addEventListener('click', closePanel);
  $('#btnClearDemo').addEventListener('click', () => {
    if (!isOwner()) { toast('ده للمالك بس.'); return; }
    if (confirm('تحذف كل البيانات التجريبية؟')) {
      S.clearDemoData();
      toast('البيانات التجريبية اتحذفت');
    }
  });
  $('#btnCloseBanner').addEventListener('click', () => {
    S.commit((s) => { s.settings.bannerHidden = true; });
  });
  $('#btnAddLead').addEventListener('click', () => {
    if (isOwner()) openModal(leadFormHTML(null));
  });

  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'aiPrompt' && panelState && panelState.type === 'member') {
      aiDrafts[panelState.id] = e.target.value;
    }
  });

  document.addEventListener('change', (e) => {
    if (!e.target || e.target.id !== 'importFile') return;
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        S.importJSON(reader.result.toString());
        closeModal();
        toast('تم الاستيراد');
      } catch (err) {
        toast('الملف مش صالح');
      }
    };
    reader.readAsText(file);
  });

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (el.disabled) return;
    if (el.tagName === 'FORM') return;
    e.preventDefault();
    handleAction(el.dataset.act, el.dataset.id, el);
  });

  document.addEventListener('submit', (e) => {
    const form = e.target;
    if (form.dataset && form.dataset.form) {
      e.preventDefault();
      handleSubmit(form);
    }
  });

  $('#modalRoot').addEventListener('click', (e) => {
    if (e.target === $('#modalRoot')) closeModal();
  });

  S.subscribe(() => renderAll());
  renderAll();
  setView(opts && opts.view ? opts.view : '3d');
  return { setView, openPanel, closePanel, toast, setChipsOpen };
}
