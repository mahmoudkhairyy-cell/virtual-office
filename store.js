// store.js — الحالة والحفظ (localStorage) + البيانات التجريبية
export const STATUSES = [
  { id: 'new', label: 'جديدة', color: '#7aa2ff' },
  { id: 'doing', label: 'قيد التنفيذ', color: '#ffb020' },
  { id: 'review', label: 'بانتظار المراجعة', color: '#c084fc' },
  { id: 'done', label: 'مكتملة', color: '#3ddc84' },
];

export const AVAILABILITIES = [
  { id: 'free', label: 'متاح', color: '#3ddc84' },
  { id: 'busy', label: 'مشغول', color: '#ffb020' },
  { id: 'meeting', label: 'في اجتماع', color: '#7aa2ff' },
  { id: 'out', label: 'خارج المكتب', color: '#8d97ab' },
];

export const KINDS = {
  owner: 'المالك',
  employee: 'موظف',
  demo: 'تجريبي',
  assistant: 'مساعد AI',
};

export const LEAD_STAGES = ['جديد', 'تم التواصل', 'عرض سعر', 'تفاوض', 'تم البيع', 'مرفوض'];

const KEY = 'virtual-office-state-v1';
const listeners = new Set();
let state = null;

export function uid(prefix) {
  return prefix + '-' + Math.random().toString(36).slice(2, 9);
}

export function isoDate(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function todayISO(offset) {
  const d = new Date();
  d.setDate(d.getDate() + (offset || 0));
  return isoDate(d);
}

export function statusMeta(id) {
  return STATUSES.find((s) => s.id === id) || STATUSES[0];
}

export function statusLabel(id) {
  return statusMeta(id).label;
}

export function availMeta(id) {
  return AVAILABILITIES.find((a) => a.id === id) || AVAILABILITIES[0];
}

export function fmtDate(iso) {
  if (!iso) return 'من غير موعد';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return iso;
  try {
    return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short' }).format(d);
  } catch (e) {
    return iso;
  }
}

export function dueInfo(iso) {
  if (!iso) return { label: 'من غير موعد', cls: '' };
  const today = todayISO();
  if (iso === today) return { label: 'النهاردة', cls: 'due-today' };
  if (iso < today) {
    const diff = Math.round((new Date(today + 'T00:00:00') - new Date(iso + 'T00:00:00')) / 86400000);
    return { label: 'متأخر ' + (diff === 1 ? 'يوم' : diff + ' أيام'), cls: 'due-bad' };
  }
  return { label: fmtDate(iso), cls: '' };
}

function demoState() {
  const now = Date.now();
  const depts = [
    { id: 'd-manage', name: 'إدارة', color: '#ff8a2b', x: -9.5, z: -6, demo: true },
    { id: 'd-ops', name: 'تشغيل', color: '#4cc9f0', x: -3.5, z: -6.5, demo: true },
    { id: 'd-prod', name: 'تنفيذ', color: '#8b5cf6', x: 2.5, z: -6.5, demo: true },
    { id: 'd-sales', name: 'تسويق ومبيعات', color: '#3ddc84', x: 8.5, z: -6, demo: true },
    { id: 'd-care', name: 'خدمة عملاء', color: '#f472b6', x: 6.5, z: 3, demo: true },
  ];
  const members = [
    { id: 'm-owner', name: 'أنت', title: 'مالك المقر', deptId: 'd-manage', kind: 'owner', color: '#ff8a2b',
      responsibilities: 'بتدير المقر والصلاحيات، وبتراجع التسليمات.', availability: 'free',
      lastUpdate: 'لسه مفيش تحديث', demo: false },
    { id: 'm-demo-1', name: 'مسؤول الإدارة', title: 'إدارة وتنسيق', deptId: 'd-manage', kind: 'demo', color: '#ffb15c',
      responsibilities: 'متابعة الخطط وتوزيع الشغل بين الأقسام.', availability: 'free',
      lastUpdate: 'راجع خطة الأسبوع', demo: true },
    { id: 'm-demo-2', name: 'مسؤول التشغيل', title: 'تشغيل', deptId: 'd-ops', kind: 'demo', color: '#4cc9f0',
      responsibilities: 'تشغيل يومي ومتابعة المواعيد.', availability: 'busy',
      lastUpdate: 'شغال على جدول التسليم', demo: true },
    { id: 'm-demo-3', name: 'مسؤول التنفيذ', title: 'تنفيذ', deptId: 'd-prod', kind: 'demo', color: '#8b5cf6',
      responsibilities: 'تنفيذ المهام وتسليم المخرجات.', availability: 'free',
      lastUpdate: 'سلّم تصميم أولي', demo: true },
    { id: 'm-demo-4', name: 'مسؤول التسويق', title: 'تسويق ومبيعات', deptId: 'd-sales', kind: 'demo', color: '#3ddc84',
      responsibilities: 'حملات التسويق ومتابعة العملاء المحتملين.', availability: 'free',
      lastUpdate: 'جهّز عرض سعر', demo: true },
    { id: 'm-demo-5', name: 'مسؤول خدمة العملاء', title: 'خدمة عملاء', deptId: 'd-care', kind: 'demo', color: '#f472b6',
      responsibilities: 'الرد على العملاء ومتابعة الشكاوى.', availability: 'meeting',
      lastUpdate: 'في اجتماع مع عميل', demo: true },
  ];
  const tasks = [
    { id: 't-demo-1', title: 'تجهيز عرض سعر لعميل جديد', project: 'عرض تجريبي', deptId: 'd-sales',
      ownerId: 'm-demo-4', due: todayISO(), status: 'doing', output: 'ملف عرض سعر PDF',
      createdAt: now, updatedAt: now, handoffs: [], demo: true },
    { id: 't-demo-2', title: 'مراجعة تقرير الأسبوع', project: 'تشغيل', deptId: 'd-ops',
      ownerId: 'm-demo-2', due: todayISO(-1), status: 'review', output: 'ملاحظات مكتوبة',
      createdAt: now, updatedAt: now, demo: true,
      handoffs: [{ at: now, fromId: 'm-demo-2', toId: 'm-owner', delivered: 'تقرير الأسبوع جاهز للمراجعة', next: 'اعتماد التقرير أو طلب تعديل', fromDeptId: 'd-ops', toDeptId: 'd-manage' }] },
    { id: 't-demo-3', title: 'تسليم تصميم البانر', project: 'حملة تجريبية', deptId: 'd-prod',
      ownerId: 'm-demo-3', due: todayISO(-2), status: 'doing', output: 'ملفات التصميم',
      createdAt: now, updatedAt: now, handoffs: [], demo: true },
    { id: 't-demo-4', title: 'تحديث بيانات العملاء', project: 'خدمة عملاء', deptId: 'd-care',
      ownerId: 'm-demo-5', due: todayISO(2), status: 'new', output: 'قاعدة بيانات محدّثة',
      createdAt: now, updatedAt: now, handoffs: [], demo: true },
  ];
  const leads = [
    { id: 'l-demo-1', name: 'عميل تجريبي ١', stage: 'عرض سعر', lastContact: todayISO(-1),
      nextAction: 'متابعة العرض', nextDate: todayISO(1), demo: true },
    { id: 'l-demo-2', name: 'عميل تجريبي ٢', stage: 'تم التواصل', lastContact: todayISO(-3),
      nextAction: 'تحديد اجتماع', nextDate: todayISO(), demo: true },
  ];
  return {
    version: 1,
    createdAt: now,
    updatedAt: now,
    settings: {
      officeName: 'مقر تجريبي',
      field: 'بيانات تجريبية قابلة للتعديل',
      userMode: 'team',
      goals: ['delivery', 'team', 'sales'],
      ownerName: 'أنت',
      role: 'owner',
      bannerHidden: false,
    },
    departments: depts,
    members,
    tasks,
    leads,
  };
}

function migrate(s) {
  if (!s || typeof s !== 'object') return demoState();
  s.settings = s.settings || {};
  s.departments = Array.isArray(s.departments) ? s.departments : [];
  s.members = Array.isArray(s.members) ? s.members : [];
  s.tasks = Array.isArray(s.tasks) ? s.tasks : [];
  s.leads = Array.isArray(s.leads) ? s.leads : [];
  s.settings.goals = Array.isArray(s.settings.goals) ? s.settings.goals : ['delivery'];
  s.settings.role = s.settings.role === 'team' ? 'team' : 'owner';
  s.version = 1;
  return s;
}

export function getState() {
  if (!state) {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw) {
      try { state = migrate(JSON.parse(raw)); } catch (e) { state = demoState(); }
    } else {
      state = demoState();
      persist();
    }
  }
  return state;
}

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('مش قادر أحفظ البيانات', e);
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit() {
  listeners.forEach((fn) => {
    try { fn(state); } catch (e) { console.error(e); }
  });
}

export function commit(mutator) {
  getState();
  const res = mutator(state);
  state.updatedAt = Date.now();
  persist();
  emit();
  return res;
}

export function memberById(id) {
  return getState().members.find((m) => m.id === id) || null;
}

export function deptById(id) {
  return getState().departments.find((d) => d.id === id) || null;
}

export function memberName(id) {
  const m = memberById(id);
  return m ? m.name : 'من غير مسؤول';
}

export function deptName(id) {
  const d = deptById(id);
  return d ? d.name : 'من غير قسم';
}

export function tasksOfMember(id) {
  return getState().tasks.filter((t) => t.ownerId === id && t.status !== 'done');
}

export function initials(name) {
  const parts = String(name || '؟').trim().split(/\s+/);
  return parts.slice(0, 2).map((p) => p[0]).join('');
}

export function exportJSON() {
  return JSON.stringify(getState(), null, 2);
}

export function importJSON(text) {
  const parsed = JSON.parse(text);
  state = migrate(parsed);
  persist();
  emit();
}

export function resetToDemo() {
  state = demoState();
  persist();
  emit();
}

export function clearDemoData() {
  commit((s) => {
    const demoMemberIds = s.members.filter((m) => m.demo).map((m) => m.id);
    s.members = s.members.filter((m) => !m.demo);
    s.tasks = s.tasks.filter((t) => !t.demo);
    s.leads = s.leads.filter((l) => !l.demo);
    s.departments = s.departments.filter((d) => !d.demo);
    // أي مهمة أو شخص لسه مربوط بقسم اتشال
    const deptIds = s.departments.map((d) => d.id);
    s.members.forEach((m) => { if (!deptIds.includes(m.deptId)) m.deptId = deptIds[0] || ''; });
    s.tasks.forEach((t) => {
      if (!deptIds.includes(t.deptId)) t.deptId = deptIds[0] || '';
      if (!s.members.some((m) => m.id === t.ownerId)) t.ownerId = s.members[0] ? s.members[0].id : '';
    });
    s.settings.bannerHidden = true;
    return demoMemberIds;
  });
}

export function hasDemoData() {
  const s = getState();
  return s.members.some((m) => m.demo) || s.tasks.some((t) => t.demo) || s.departments.some((d) => d.demo);
}

/* ---------- عمليات أساسية ---------- */

export function addMember(data) {
  return commit((s) => {
    const m = {
      id: uid('m'),
      name: data.name,
      title: data.title || '',
      deptId: data.deptId || (s.departments[0] ? s.departments[0].id : ''),
      kind: data.kind || 'employee',
      color: data.color || '#7aa2ff',
      responsibilities: data.responsibilities || '',
      availability: data.availability || 'free',
      lastUpdate: data.lastUpdate || 'لسه مفيش تحديث',
      demo: false,
    };
    s.members.push(m);
    return m;
  });
}

export function updateMember(id, patch) {
  commit((s) => {
    const m = s.members.find((x) => x.id === id);
    if (m) Object.assign(m, patch);
  });
}

export function removeMember(id) {
  commit((s) => {
    const m = s.members.find((x) => x.id === id);
    if (!m || m.kind === 'owner') return;
    s.members = s.members.filter((x) => x.id !== id);
    const fallback = s.members[0] ? s.members[0].id : '';
    s.tasks.forEach((t) => { if (t.ownerId === id) t.ownerId = fallback; });
  });
}

export function addDept(data) {
  return commit((s) => {
    const n = s.departments.length;
    const d = {
      id: uid('d'),
      name: data.name,
      color: data.color || '#7aa2ff',
      x: data.x !== undefined ? data.x : -9.5 + (n % 4) * 6,
      z: data.z !== undefined ? data.z : -6 + Math.floor(n / 4) * 8,
      demo: false,
    };
    s.departments.push(d);
    return d;
  });
}

export function updateDept(id, patch) {
  commit((s) => {
    const d = s.departments.find((x) => x.id === id);
    if (d) Object.assign(d, patch);
  });
}

export function removeDept(id) {
  commit((s) => {
    const d = s.departments.find((x) => x.id === id);
    if (!d) return;
    s.departments = s.departments.filter((x) => x.id !== id);
    const fallback = s.departments[0] ? s.departments[0].id : '';
    s.members.forEach((m) => { if (m.deptId === id) m.deptId = fallback; });
    s.tasks.forEach((t) => { if (t.deptId === id) t.deptId = fallback; });
  });
}

export function addTask(data) {
  return commit((s) => {
    const owner = s.members.find((m) => m.id === data.ownerId);
    const t = {
      id: uid('t'),
      title: data.title,
      project: data.project || '',
      deptId: (owner && owner.deptId) || data.deptId || (s.departments[0] ? s.departments[0].id : ''),
      ownerId: data.ownerId || '',
      due: data.due || '',
      status: data.status || 'new',
      output: data.output || '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      handoffs: [],
      demo: false,
    };
    s.tasks.push(t);
    return t;
  });
}

export function updateTask(id, patch) {
  commit((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    const owner = patch.ownerId ? s.members.find((m) => m.id === patch.ownerId) : null;
    Object.assign(t, patch);
    if (owner) t.deptId = owner.deptId;
    t.updatedAt = Date.now();
  });
}

export function removeTask(id) {
  commit((s) => {
    s.tasks = s.tasks.filter((t) => t.id !== id);
  });
}

/**
 * نقل مهمة لحالة تانية. لو اتنقلت لقسم تاني أو للمراجعة بنسجّل تسليم.
 * info = { delivered, next, note }
 */
export function moveTask(id, status, info) {
  commit((s) => {
    const t = s.tasks.find((x) => x.id === id);
    if (!t) return;
    const fromStatus = t.status;
    const fromOwner = t.ownerId;
    const fromDept = t.deptId;
    t.status = status;
    t.updatedAt = Date.now();
    const info2 = info || {};
    const nextOwnerId = info2.nextOwnerId || t.ownerId;
    const nextOwner = s.members.find((m) => m.id === nextOwnerId);
    const changedOwner = nextOwnerId && nextOwnerId !== fromOwner;
    const changedDept = nextOwner && nextOwner.deptId !== fromDept;
    if (changedOwner) t.ownerId = nextOwnerId;
    if (changedDept) t.deptId = nextOwner.deptId;
    if (status === 'review' || status === 'done' || changedOwner || changedDept) {
      t.handoffs = t.handoffs || [];
      t.handoffs.push({
        at: Date.now(),
        fromId: fromOwner,
        toId: t.ownerId,
        delivered: info2.delivered || t.output || t.title,
        next: info2.next || (status === 'review' ? 'مراجعة المخرج واعتماده' : ''),
        note: info2.note || '',
        fromStatus,
        toStatus: status,
        fromDeptId: fromDept,
        toDeptId: t.deptId,
      });
    }
  });
}

export function addLead(data) {
  return commit((s) => {
    const l = {
      id: uid('l'),
      name: data.name,
      stage: data.stage || LEAD_STAGES[0],
      lastContact: data.lastContact || todayISO(),
      nextAction: data.nextAction || '',
      nextDate: data.nextDate || '',
      demo: false,
    };
    s.leads.push(l);
    return l;
  });
}

export function updateLead(id, patch) {
  commit((s) => {
    const l = s.leads.find((x) => x.id === id);
    if (l) Object.assign(l, patch);
  });
}

export function removeLead(id) {
  commit((s) => {
    s.leads = s.leads.filter((l) => l.id !== id);
  });
}

export function todayBuckets() {
  const s = getState();
  const today = todayISO();
  const open = s.tasks.filter((t) => t.status !== 'done');
  return {
    overdue: open.filter((t) => t.due && t.due < today),
    dueToday: open.filter((t) => t.due === today),
    waiting: open.filter((t) => t.status === 'review'),
    noDate: open.filter((t) => !t.due),
  };
}
