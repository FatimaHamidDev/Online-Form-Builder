/* ==========================================================
   Teaform — builder app
   ----------------------------------------------------------
   Data flow:
     user action → change state.form → commit() saves a history
     snapshot + localStorage → render functions redraw the UI
     from state. The DOM is never the source of truth.
   ========================================================== */

const STORAGE_KEY = 'teaform:form';
const THEME_KEY = 'teaform:theme';
// Keys used before the rename, read once so existing work is not lost.
const OLD_STORAGE_KEY = 'inkform:form';
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const state = {
  form: null,
  selectedId: null,
  mode: 'build',
  previewWidth: 'desktop',
  responses: [],
};

const OPERATORS = [
  { id: 'equals', name: 'is', needsValue: true },
  { id: 'not_equals', name: 'is not', needsValue: true },
  { id: 'contains', name: 'contains', needsValue: true },
  { id: 'greater_than', name: 'is more than', needsValue: true },
  { id: 'less_than', name: 'is less than', needsValue: true },
  { id: 'is_filled', name: 'is answered', needsValue: false },
  { id: 'is_empty', name: 'is not answered', needsValue: false },
];

const els = {
  palette: $('#palette'),
  desk: $('#desk'),
  sheetWrap: $('#sheetWrap'),
  fieldList: $('#fieldList'),
  formTitle: $('#formTitle'),
  formDesc: $('#formDesc'),
  inspector: $('#inspector'),
  previewWrap: $('#previewWrap'),
  previewSheet: $('#previewSheet'),
  saveState: $('#saveState'),
  undoBtn: $('#undoBtn'),
  redoBtn: $('#redoBtn'),
  toast: $('#toast'),
};

/* ---------------- Utilities ---------------- */

function esc(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function getField(id) {
  return state.form.fields.find((f) => f.id === id) || null;
}

function selectedField() {
  return state.selectedId ? getField(state.selectedId) : null;
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  let target = obj;
  keys.slice(0, -1).forEach((k) => {
    if (typeof target[k] !== 'object' || target[k] === null) target[k] = {};
    target = target[k];
  });
  const last = keys[keys.length - 1];
  if (value === undefined) delete target[last];
  else target[last] = value;
}

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}

function isMobile() {
  return window.matchMedia('(max-width: 900px)').matches;
}

/* ---------------- History (undo / redo) + autosave ---------------- */

const history = { past: [], future: [] };
let snapshot = '';
let commitTimer = null;
let saveTimer = null;

function commit() {
  clearTimeout(commitTimer);
  commitTimer = null;
  const next = JSON.stringify(state.form);
  if (next === snapshot) return;
  history.past.push(snapshot);
  if (history.past.length > 150) history.past.shift();
  history.future = [];
  snapshot = next;
  persist();
  updateHistoryButtons();
}

// Typing in a text box commits after a short pause, so one word = one undo step.
function scheduleCommit() {
  els.saveState.textContent = 'Editing…';
  clearTimeout(commitTimer);
  commitTimer = setTimeout(commit, 450);
}

function flushCommit() {
  if (commitTimer) commit();
}

function restore(json) {
  state.form = JSON.parse(json);
  snapshot = json;
  if (state.selectedId && !getField(state.selectedId)) state.selectedId = null;
  persist();
  renderAll();
  updateHistoryButtons();
}

function undo() {
  flushCommit();
  if (!history.past.length) return;
  history.future.push(snapshot);
  restore(history.past.pop());
  toast('Undone');
}

function redo() {
  flushCommit();
  if (!history.future.length) return;
  history.past.push(snapshot);
  restore(history.future.pop());
  toast('Redone');
}

function updateHistoryButtons() {
  els.undoBtn.disabled = !history.past.length;
  els.redoBtn.disabled = !history.future.length;
}

function persist() {
  els.saveState.textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.form));
      els.saveState.textContent = 'Saved';
    } catch (e) {
      els.saveState.textContent = 'Not saved — storage is unavailable';
    }
  }, 250);
}

function loadSaved() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(OLD_STORAGE_KEY);
    if (!raw) return null;
    return normalizeForm(JSON.parse(raw));
  } catch (e) {
    return null;
  }
}

/* Accepts the current schema and the older v1 format (a bare array of fields). */
function normalizeForm(data) {
  const raw = Array.isArray(data) ? { fields: data } : data;
  if (!raw || !Array.isArray(raw.fields)) throw new Error('The file has no "fields" list.');
  const form = createForm({
    title: typeof raw.title === 'string' ? raw.title : 'Imported form',
    description: raw.description || '',
    submitLabel: raw.submitLabel || 'Send response',
    successMessage: raw.successMessage || 'Thanks — your response has been recorded.',
  });
  const unknown = [];
  form.fields = raw.fields
    .filter((f) => {
      const ok = f && FIELD_TYPES[f.type];
      if (!ok) unknown.push(f && f.type);
      return ok;
    })
    .map((f) => {
      const field = createField(f.type, f);
      field.id = f.id != null ? String(f.id) : uid();
      if (!Array.isArray(field.options)) field.options = [];
      if (field.logic && field.logic.fieldId != null) field.logic.fieldId = String(field.logic.fieldId);
      return field;
    });
  form._skipped = unknown.length;
  return form;
}

/* ---------------- Field operations ---------------- */

function addField(type, index) {
  const field = createField(type);
  const list = state.form.fields;
  if (index === undefined) {
    const sel = list.findIndex((f) => f.id === state.selectedId);
    index = sel > -1 ? sel + 1 : list.length;
  }
  list.splice(index, 0, field);
  state.selectedId = field.id;
  commit();
  renderAll();
  revealField(field.id, true);
  return field;
}

function moveField(id, toIndex) {
  const list = state.form.fields;
  const from = list.findIndex((f) => f.id === id);
  if (from < 0) return;
  const [field] = list.splice(from, 1);
  toIndex = Math.max(0, Math.min(toIndex, list.length));
  list.splice(toIndex, 0, field);
  commit();
  renderCanvas();
  renderInspector();
}

function nudgeField(id, delta) {
  const idx = state.form.fields.findIndex((f) => f.id === id);
  const to = idx + delta;
  if (idx < 0 || to < 0 || to >= state.form.fields.length) return;
  moveField(id, to);
  revealField(id);
}

function duplicateField(id) {
  const list = state.form.fields;
  const idx = list.findIndex((f) => f.id === id);
  if (idx < 0) return;
  const copy = JSON.parse(JSON.stringify(list[idx]));
  copy.id = uid();
  if (!isLayout(copy.type)) copy.label = `${copy.label} (copy)`;
  list.splice(idx + 1, 0, copy);
  state.selectedId = copy.id;
  commit();
  renderAll();
  revealField(copy.id, true);
  toast('Field duplicated');
}

function deleteField(id) {
  const list = state.form.fields;
  const idx = list.findIndex((f) => f.id === id);
  if (idx < 0) return;
  list.splice(idx, 1);
  // Conditions that pointed at the deleted field no longer make sense.
  list.forEach((f) => { if (f.logic && f.logic.fieldId === id) f.logic = null; });
  if (state.selectedId === id) {
    const next = list[idx] || list[idx - 1];
    state.selectedId = next ? next.id : null;
  }
  commit();
  renderAll();
  toast('Field removed', { label: 'Undo', run: undo });
}

function selectField(id, { focusCard = false } = {}) {
  flushCommit();
  state.selectedId = id;
  $$('.field-card', els.fieldList).forEach((c) => c.classList.toggle('is-selected', c.dataset.id === id));
  renderInspector();
  document.body.classList.toggle('insp-open', !!id && isMobile());
  if (focusCard && id) {
    const card = els.fieldList.querySelector(`[data-id="${id}"]`);
    if (card) card.focus({ preventScroll: true });
  }
}

function revealField(id, flash = false) {
  const card = els.fieldList.querySelector(`[data-id="${id}"]`);
  if (!card) return;
  card.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (flash) {
    card.classList.add('is-new');
    setTimeout(() => card.classList.remove('is-new'), 900);
  }
}

/* ---------------- Rendering: palette ---------------- */

function renderPalette() {
  els.palette.innerHTML = FIELD_GROUPS.map((g) => `
    <div class="pal-group">
      <h3 class="pal-title">${g.name}</h3>
      ${Object.entries(FIELD_TYPES)
        .filter(([, t]) => t.group === g.id)
        .map(([type, t]) => `
          <button class="pal-item" draggable="true" data-type="${type}" title="${esc(t.blurb)}">
            <span class="pal-icon">${icon(type)}</span>
            <span class="pal-text"><span class="pal-name">${t.name}</span><span class="pal-blurb">${t.blurb}</span></span>
          </button>`).join('')}
    </div>`).join('');
}

/* ---------------- Rendering: canvas (the sheet) ---------------- */

function renderCanvas() {
  const { form } = state;
  if (document.activeElement !== els.formTitle) els.formTitle.value = form.title;
  if (document.activeElement !== els.formDesc) els.formDesc.value = form.description;
  autosize(els.formDesc);

  const fields = form.fields;
  if (!fields.length) {
    els.fieldList.innerHTML = `
      <li class="empty-sheet">
        <div class="empty-art" aria-hidden="true">${icon('pen')}</div>
        <p class="empty-title">This sheet is blank</p>
        <p class="empty-text">Drag a field here from the left, or click one to add it.</p>
        <button class="btn btn-quiet" data-action="open-templates">Start from a template</button>
      </li>`;
    return;
  }

  let page = 1;
  els.fieldList.innerHTML = fields.map((f, i) => {
    if (f.type === 'pagebreak') page += 1;
    return fieldCard(f, i, page);
  }).join('');
}

function fieldCard(f, index, page) {
  const selected = f.id === state.selectedId;
  const half = f.width === 'half' && !isLayout(f.type);
  const cls = ['field-card', `t-${f.type}`, selected && 'is-selected', half && 'is-half'].filter(Boolean).join(' ');
  const name = FIELD_TYPES[f.type].name;
  const last = index === state.form.fields.length - 1;

  return `
    <li class="${cls}" data-id="${f.id}" draggable="true" tabindex="0"
        aria-label="${esc(name)}: ${esc(f.label)}" aria-current="${selected}">
      <div class="fc-body">${fieldPreview(f, page)}</div>
      <div class="fc-tools" role="toolbar" aria-label="Field actions">
        <span class="fc-grip" title="Drag to reorder">${icon('grip')}</span>
        <button class="tool" data-action="up" aria-label="Move up" ${index === 0 ? 'disabled' : ''}>${icon('up')}</button>
        <button class="tool" data-action="down" aria-label="Move down" ${last ? 'disabled' : ''}>${icon('down')}</button>
        <button class="tool" data-action="duplicate" aria-label="Duplicate">${icon('copy')}</button>
        <button class="tool tool-danger" data-action="delete" aria-label="Delete">${icon('trash')}</button>
      </div>
    </li>`;
}

function fieldPreview(f, page) {
  if (f.type === 'pagebreak') {
    return `<div class="perf"><span class="perf-label">Page ${page}${f.label ? `: ${esc(f.label)}` : ''}</span></div>`;
  }
  if (f.type === 'heading') {
    return `<h3 class="fc-heading"><span class="hl">${esc(f.label) || 'Section title'}</span></h3>
      ${f.help ? `<p class="fc-help">${esc(f.help)}</p>` : ''}${badges(f)}`;
  }
  if (f.type === 'paragraph') {
    return `<p class="fc-para"><span class="hl">${esc(f.label)}</span></p>${badges(f)}`;
  }

  const label = `<p class="fc-label"><span class="hl">${esc(f.label) || 'Untitled question'}</span>${f.required ? '<span class="req" aria-label="required">*</span>' : ''}</p>`;
  const help = f.help ? `<p class="fc-help">${esc(f.help)}</p>` : '';
  return `${label}${help}<div class="mock" inert>${mockControl(f)}</div>${badges(f)}`;
}

function mockControl(f) {
  const ph = (text) => `<span class="mock-ph">${esc(text)}</span>`;
  switch (f.type) {
    case 'textarea':
      return `<div class="mock-input mock-tall">${ph(f.placeholder || 'Long answer')}</div>`;
    case 'select':
      return `<div class="mock-input mock-select">${ph(f.placeholder || 'Choose…')}${icon('down')}</div>`;
    case 'radio':
    case 'checkbox':
      return `<ul class="mock-choices">${(f.options.length ? f.options : ['No options yet'])
        .map((o) => `<li><span class="mock-mark ${f.type}"></span>${esc(o)}</li>`).join('')}</ul>`;
    case 'rating':
      return `<div class="mock-stars">${Array.from({ length: Number(f.scale) || 5 }, () => icon('rating')).join('')}</div>`;
    case 'file':
      return `<div class="mock-file"><span class="mock-file-btn">Browse</span>${ph('No file chosen')}</div>`;
    case 'date':
      return `<div class="mock-input mock-select">${ph('dd / mm / yyyy')}${icon('date')}</div>`;
    default: {
      const hints = { email: 'name@example.com', number: '0', phone: '+92 …', text: 'Short answer' };
      return `<div class="mock-input">${ph(f.placeholder || hints[f.type] || '')}</div>`;
    }
  }
}

function badges(f) {
  const out = [];
  if (f.logic && f.logic.fieldId) {
    const src = getField(f.logic.fieldId);
    const op = OPERATORS.find((o) => o.id === f.logic.operator);
    if (src && op) {
      out.push(`<span class="badge badge-logic">${icon('logic')}Shown when “${esc(truncate(src.label, 28))}” ${op.name}${op.needsValue ? ` ${esc(f.logic.value || '…')}` : ''}</span>`);
    } else {
      out.push(`<span class="badge badge-warn">${icon('logic')}Condition needs a question</span>`);
    }
  }
  const v = f.validation || {};
  if (v.minLength || v.maxLength) out.push(`<span class="badge">${rangeText(v.minLength, v.maxLength)} characters</span>`);
  if (f.type === 'number' && (has(v.min) || has(v.max))) out.push(`<span class="badge">Between ${rangeText(v.min, v.max)}</span>`);
  if (v.minChoices || v.maxChoices) out.push(`<span class="badge">Pick ${rangeText(v.minChoices, v.maxChoices)}</span>`);
  if (v.pattern) out.push(`<span class="badge">Custom format</span>`);
  return out.length ? `<div class="badges">${out.join('')}</div>` : '';
}

const has = (v) => v !== undefined && v !== null && v !== '';
function rangeText(min, max) {
  if (has(min) && has(max)) return `${min}–${max}`;
  if (has(min)) return `${min} or more`;
  return `up to ${max}`;
}
function truncate(s, n) {
  s = String(s || '');
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

function autosize(ta) {
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 'px';
}

/* ---------------- Rendering: inspector ---------------- */

function renderInspector() {
  if (state.mode === 'preview') {
    els.inspector.innerHTML = responsesPanel();
    return;
  }
  const f = selectedField();
  els.inspector.innerHTML = f ? fieldSettings(f) : formSettings();
  $$('textarea', els.inspector).forEach(autosize);
}

function formSettings() {
  const { form } = state;
  const questions = form.fields.filter((f) => !isLayout(f.type)).length;
  const pages = form.fields.filter((f) => f.type === 'pagebreak').length + 1;
  const conditional = form.fields.filter((f) => f.logic && f.logic.fieldId).length;
  const required = form.fields.filter((f) => f.required).length;

  return `
    <div class="insp-head">
      <span class="insp-icon">${icon('settings')}</span>
      <div><h2 class="insp-title">Form settings</h2><p class="insp-sub">Select a field on the sheet to edit it</p></div>
    </div>

    <dl class="stats">
      <div><dt>Questions</dt><dd>${questions}</dd></div>
      <div><dt>Pages</dt><dd>${pages}</dd></div>
      <div><dt>Required</dt><dd>${required}</dd></div>
      <div><dt>Conditional</dt><dd>${conditional}</dd></div>
    </dl>

    <section class="insp-sec">
      <h3 class="sec-title">Text</h3>
      ${textInput('Title', 'title', form.title, { form: true })}
      ${textArea('Description', 'description', form.description, { form: true })}
    </section>
    <section class="insp-sec">
      <h3 class="sec-title">After the last question</h3>
      ${textInput('Submit button', 'submitLabel', form.submitLabel, { form: true })}
      ${textArea('Message after sending', 'successMessage', form.successMessage, { form: true })}
    </section>
    <section class="insp-sec">
      <button class="btn btn-quiet btn-block" data-action="clear-form" ${form.fields.length ? '' : 'disabled'}>${icon('trash')}Clear all fields</button>
    </section>`;
}

function fieldSettings(f) {
  const t = FIELD_TYPES[f.type];
  const sections = [];

  // Content
  const content = [];
  if (f.type === 'paragraph') content.push(textArea('Text', 'label', f.label));
  else if (f.type === 'pagebreak') content.push(textInput('Next page title', 'label', f.label, { hint: 'Shown in the progress bar' }));
  else content.push(textInput(f.type === 'heading' ? 'Title' : 'Question', 'label', f.label));
  if (PLACEHOLDER_TYPES.includes(f.type) || f.type === 'select') {
    content.push(textInput('Placeholder', 'placeholder', f.placeholder, { hint: f.type === 'select' ? 'Text shown before a choice is made' : 'Example text inside the box' }));
  }
  if (!['paragraph', 'pagebreak'].includes(f.type)) {
    content.push(textArea(f.type === 'heading' ? 'Subtitle' : 'Help text', 'help', f.help));
  }
  sections.push(section('Content', content.join('')));

  // Options
  if (isChoice(f.type)) sections.push(section('Options', optionsEditor(f)));

  // Rules
  if (!isLayout(f.type)) {
    const rules = [];
    rules.push(toggle('Required', 'required', f.required, 'People must answer before sending'));
    rules.push(segmented('Width', 'width', f.width, [['full', 'Full'], ['half', 'Half']]));
    const v = f.validation || {};
    if (['text', 'textarea'].includes(f.type)) {
      rules.push(`<div class="row-2">${numInput('Min characters', 'validation.minLength', v.minLength, 0)}${numInput('Max characters', 'validation.maxLength', v.maxLength, 1)}</div>`);
    }
    if (f.type === 'text') {
      rules.push(textInput('Format (regular expression)', 'validation.pattern', v.pattern, { hint: 'For example ^[A-Z]{3}-\\d{4}$', mono: true }));
      if (v.pattern) rules.push(textInput('Message when the format is wrong', 'validation.patternMessage', v.patternMessage));
    }
    if (f.type === 'number') {
      rules.push(`<div class="row-2">${numInput('Minimum', 'validation.min', v.min)}${numInput('Maximum', 'validation.max', v.max)}</div>`);
    }
    if (f.type === 'checkbox') {
      rules.push(`<div class="row-2">${numInput('Pick at least', 'validation.minChoices', v.minChoices, 0)}${numInput('Pick at most', 'validation.maxChoices', v.maxChoices, 1)}</div>`);
    }
    if (f.type === 'rating') rules.push(numInput('Number of stars', 'scale', f.scale, 3, 10));
    if (f.type === 'file') rules.push(textInput('Allowed file types', 'accept', f.accept, { hint: 'For example .pdf,.docx or image/*' }));
    sections.push(section('Rules', rules.join('')));
  }

  // Conditional logic
  if (f.type !== 'pagebreak') sections.push(section('Visibility', logicEditor(f), 'logic'));

  return `
    <div class="insp-head">
      <span class="insp-icon">${icon(f.type)}</span>
      <div><h2 class="insp-title">${t.name}</h2><p class="insp-sub">${t.blurb}</p></div>
      <button class="icon-btn show-sm" data-action="close-sheet" aria-label="Close settings">${icon('x')}</button>
    </div>
    ${sections.join('')}
    <div class="insp-foot">
      <button class="btn btn-quiet" data-action="deselect">${icon('settings')}Form settings</button>
      <span class="spacer"></span>
      <button class="icon-btn" data-action="duplicate-selected" title="Duplicate (Ctrl+D)" aria-label="Duplicate field">${icon('copy')}</button>
      <button class="icon-btn icon-danger" data-action="delete-selected" title="Delete" aria-label="Delete field">${icon('trash')}</button>
    </div>`;
}

function section(title, body, extra = '') {
  return `<section class="insp-sec ${extra}"><h3 class="sec-title">${title}</h3>${body}</section>`;
}

let ctrlCount = 0;
function ctrlId() { ctrlCount += 1; return `ctl-${ctrlCount}`; }

function textInput(label, path, value, { form = false, hint = '', mono = false } = {}) {
  const id = ctrlId();
  return `<div class="ctl">
    <label for="${id}">${label}</label>
    <input id="${id}" type="text" class="inp ${mono ? 'mono' : ''}" ${form ? 'data-form-path' : 'data-path'}="${path}" value="${esc(value ?? '')}" autocomplete="off" spellcheck="${mono ? 'false' : 'true'}">
    ${hint ? `<p class="ctl-hint">${esc(hint)}</p>` : ''}
  </div>`;
}

function textArea(label, path, value, { form = false } = {}) {
  const id = ctrlId();
  return `<div class="ctl">
    <label for="${id}">${label}</label>
    <textarea id="${id}" class="inp" rows="2" ${form ? 'data-form-path' : 'data-path'}="${path}">${esc(value ?? '')}</textarea>
  </div>`;
}

function numInput(label, path, value, min, max) {
  const id = ctrlId();
  return `<div class="ctl">
    <label for="${id}">${label}</label>
    <input id="${id}" type="number" class="inp" data-path="${path}" data-kind="number" value="${has(value) ? esc(value) : ''}" ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} placeholder="—">
  </div>`;
}

function toggle(label, path, checked, hint) {
  const id = ctrlId();
  return `<div class="ctl ctl-toggle">
    <label for="${id}"><span>${label}</span>${hint ? `<span class="ctl-hint">${hint}</span>` : ''}</label>
    <input id="${id}" type="checkbox" role="switch" class="switch" data-path="${path}" data-kind="bool" ${checked ? 'checked' : ''}>
  </div>`;
}

function segmented(label, path, value, items) {
  return `<div class="ctl">
    <span class="ctl-label">${label}</span>
    <div class="seg seg-full" role="group" aria-label="${label}">
      ${items.map(([v, name]) => `<button class="seg-btn ${value === v ? 'is-active' : ''}" data-action="set" data-path="${path}" data-value="${v}" aria-pressed="${value === v}">${name}</button>`).join('')}
    </div>
  </div>`;
}

function optionsEditor(f) {
  const rows = f.options.map((o, i) => `
    <li class="opt-row">
      <span class="opt-mark ${f.type}" aria-hidden="true"></span>
      <label class="sr-only" for="opt-${i}">Option ${i + 1}</label>
      <input id="opt-${i}" class="inp" type="text" data-opt="${i}" value="${esc(o)}" autocomplete="off">
      <button class="tool" data-action="opt-up" data-index="${i}" aria-label="Move option up" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button class="tool tool-danger" data-action="opt-remove" data-index="${i}" aria-label="Remove option" ${f.options.length <= 1 ? 'disabled' : ''}>${icon('x')}</button>
    </li>`).join('');
  return `<ol class="opt-list">${rows}</ol>
    <button class="btn btn-quiet btn-block" data-action="opt-add">${icon('plus')}Add option</button>
    <p class="ctl-hint">Tip: paste a list with one option per line into any box to add them all.</p>`;
}

function logicEditor(f) {
  const idx = state.form.fields.findIndex((x) => x.id === f.id);
  const sources = state.form.fields.slice(0, idx).filter((x) => !isLayout(x.type));
  const on = !!f.logic;

  let body = '';
  if (on) {
    if (!sources.length) {
      body = `<p class="note">Add a question above this one, then you can show this field based on its answer.</p>`;
    } else {
      const lg = f.logic;
      const src = getField(lg.fieldId);
      const op = OPERATORS.find((o) => o.id === lg.operator) || OPERATORS[0];
      const allowed = OPERATORS.filter((o) => {
        if (!src) return true;
        if (['greater_than', 'less_than'].includes(o.id)) return ['number', 'rating'].includes(src.type);
        if (o.id === 'contains') return src.type !== 'rating';
        return true;
      });
      let valueCtl = '';
      if (op.needsValue) {
        if (src && isChoice(src.type)) {
          valueCtl = `<select class="inp" data-logic="value" aria-label="Answer">
            <option value="">Choose an answer…</option>
            ${src.options.map((o) => `<option ${o === lg.value ? 'selected' : ''}>${esc(o)}</option>`).join('')}
          </select>`;
        } else if (src && src.type === 'rating') {
          valueCtl = `<select class="inp" data-logic="value" aria-label="Stars">
            ${Array.from({ length: Number(src.scale) || 5 }, (_, i) => `<option value="${i + 1}" ${String(i + 1) === String(lg.value) ? 'selected' : ''}>${i + 1} star${i ? 's' : ''}</option>`).join('')}
          </select>`;
        } else {
          valueCtl = `<input class="inp" type="${src && src.type === 'number' ? 'number' : 'text'}" data-logic="value" value="${esc(lg.value || '')}" placeholder="Answer" aria-label="Answer">`;
        }
      }
      body = `<div class="logic-sentence">
        <span class="logic-word">Show when</span>
        <select class="inp" data-logic="fieldId" aria-label="Question">
          <option value="">Choose a question…</option>
          ${sources.map((s) => `<option value="${s.id}" ${s.id === lg.fieldId ? 'selected' : ''}>${esc(truncate(s.label, 40))}</option>`).join('')}
        </select>
        <select class="inp" data-logic="operator" aria-label="Condition">
          ${allowed.map((o) => `<option value="${o.id}" ${o.id === op.id ? 'selected' : ''}>${o.name}</option>`).join('')}
        </select>
        ${valueCtl}
      </div>`;
    }
  }

  const id = ctrlId();
  return `<div class="ctl ctl-toggle">
      <label for="${id}"><span>Only show this when…</span><span class="ctl-hint">Hide it until an earlier answer matches</span></label>
      <input id="${id}" type="checkbox" role="switch" class="switch" data-action="toggle-logic" ${on ? 'checked' : ''}>
    </div>${body}`;
}

function responsesPanel() {
  const items = state.responses.map((r, i) => `
    <li class="resp">
      <p class="resp-head"><span>Response ${state.responses.length - i}</span><time>${r.time}</time></p>
      <dl>${Object.entries(r.data).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${v === null ? '<span class="muted">No answer</span>' : esc(Array.isArray(v) ? v.join(', ') : v)}</dd></div>`).join('')}</dl>
    </li>`).join('');

  return `
    <div class="insp-head">
      <span class="insp-icon">${icon('inbox')}</span>
      <div><h2 class="insp-title">Test responses</h2><p class="insp-sub">Answers you send in Preview appear here</p></div>
    </div>
    ${state.responses.length
      ? `<ol class="resp-list">${items}</ol><button class="btn btn-quiet btn-block" data-action="clear-responses">Clear test responses</button>`
      : `<div class="resp-empty">${icon('inbox')}<p>Fill in the form and send it to see exactly what data it collects.</p></div>`}`;
}

/* ---------------- Rendering: preview ---------------- */

function renderPreview() {
  els.previewSheet.classList.toggle('is-mobile', state.previewWidth === 'mobile');
  formRuntime(state.form, els.previewSheet, {
    onSubmit: (data) => {
      state.responses.unshift({ data, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) });
      renderInspector();
    },
  });
}

function setMode(mode) {
  flushCommit();
  state.mode = mode;
  document.body.dataset.mode = mode;
  $$('.mode-btn').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === mode)));
  els.sheetWrap.hidden = mode !== 'build';
  els.previewWrap.hidden = mode !== 'preview';
  document.body.classList.remove('insp-open');
  if (mode === 'preview') renderPreview();
  renderInspector();
  els.desk.scrollTop = 0;
}

function renderAll() {
  renderCanvas();
  renderInspector();
  if (state.mode === 'preview') renderPreview();
}

/* ---------------- Events: canvas ---------------- */

els.fieldList.addEventListener('click', (e) => {
  const actionBtn = e.target.closest('[data-action]');
  const card = e.target.closest('.field-card');
  if (actionBtn && actionBtn.dataset.action === 'open-templates') return openDialog('templatesDialog');
  if (!card) return;
  const id = card.dataset.id;
  if (actionBtn) {
    e.stopPropagation();
    const a = actionBtn.dataset.action;
    if (a === 'up') nudgeField(id, -1);
    if (a === 'down') nudgeField(id, 1);
    if (a === 'duplicate') duplicateField(id);
    if (a === 'delete') deleteField(id);
    return;
  }
  selectField(id);
});

els.fieldList.addEventListener('keydown', (e) => {
  const card = e.target.closest('.field-card');
  if (!card || e.target !== card) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    selectField(card.dataset.id);
    const first = els.inspector.querySelector('input, textarea, select');
    if (first) first.focus();
  }
});

// Clicking the empty desk around the sheet deselects.
els.desk.addEventListener('click', (e) => {
  if (state.mode !== 'build') return;
  if (e.target === els.desk || e.target === els.sheetWrap) selectField(null);
});

els.formTitle.addEventListener('input', () => {
  state.form.title = els.formTitle.value;
  syncFormInput('title', els.formTitle.value);
  scheduleCommit();
});
els.formDesc.addEventListener('input', () => {
  state.form.description = els.formDesc.value;
  autosize(els.formDesc);
  syncFormInput('description', els.formDesc.value);
  scheduleCommit();
});
[els.formTitle, els.formDesc].forEach((el) => el.addEventListener('focus', () => {
  if (state.selectedId) selectField(null);
}));

function syncFormInput(path, value) {
  const other = els.inspector.querySelector(`[data-form-path="${path}"]`);
  if (other && other !== document.activeElement) other.value = value;
}

/* ---------------- Events: drag and drop ---------------- */

let drag = null;
const dropLine = document.createElement('li');
dropLine.className = 'drop-line';
dropLine.setAttribute('aria-hidden', 'true');

els.palette.addEventListener('dragstart', (e) => {
  const item = e.target.closest('.pal-item');
  if (!item) return;
  drag = { kind: 'new', type: item.dataset.type };
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData('text/plain', item.dataset.type);
  document.body.classList.add('is-dragging');
});

els.fieldList.addEventListener('dragstart', (e) => {
  const card = e.target.closest('.field-card');
  if (!card) return;
  drag = { kind: 'move', id: card.dataset.id };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', card.dataset.id);
  requestAnimationFrame(() => card.classList.add('is-dragging'));
  document.body.classList.add('is-dragging');
});

els.desk.addEventListener('dragover', (e) => {
  if (!drag || state.mode !== 'build') return;
  e.preventDefault();
  e.dataTransfer.dropEffect = drag.kind === 'new' ? 'copy' : 'move';
  placeDropLine(e.clientX, e.clientY);
});

els.desk.addEventListener('dragleave', (e) => {
  if (!els.desk.contains(e.relatedTarget)) dropLine.remove();
});

els.desk.addEventListener('drop', (e) => {
  if (!drag) return;
  e.preventDefault();
  const index = dropIndex();
  if (drag.kind === 'new') addField(drag.type, index);
  else {
    moveField(drag.id, index);
    selectField(drag.id);
  }
  endDrag();
});

document.addEventListener('dragend', endDrag);

function cardsForDrop() {
  return $$('.field-card', els.fieldList).filter((c) => !c.classList.contains('is-dragging'));
}

// The drop line is drawn as an overlay so it never shifts the layout while dragging.
let dropAt = null;

function placeDropLine(x, y) {
  const empty = els.fieldList.querySelector('.empty-sheet');
  if (empty) {
    empty.classList.add('is-target');
    dropAt = 0;
    return;
  }
  const cards = cardsForDrop();
  let index = cards.findIndex((c) => {
    const r = c.getBoundingClientRect();
    if (y < r.top) return true;
    if (y > r.bottom) return false;
    return c.classList.contains('is-half') ? x < r.left + r.width / 2 : y < r.top + r.height / 2;
  });
  if (index === -1) index = cards.length;
  dropAt = index;

  const list = els.fieldList.getBoundingClientRect();
  const before = cards[index];
  const prev = cards[index - 1];
  dropLine.classList.remove('is-vertical');
  if (before && prev && Math.abs(before.getBoundingClientRect().top - prev.getBoundingClientRect().top) < 4) {
    // Between two half-width fields on the same row: draw a vertical line.
    const r = before.getBoundingClientRect();
    dropLine.classList.add('is-vertical');
    Object.assign(dropLine.style, { left: `${r.left - list.left - 8}px`, top: `${r.top - list.top}px`, width: '3px', height: `${r.height}px` });
  } else {
    const ref = before || prev;
    const r = ref ? ref.getBoundingClientRect() : list;
    const top = before ? r.top - list.top - 3 : r.bottom - list.top + 1;
    const wide = !ref || !ref.classList.contains('is-half');
    Object.assign(dropLine.style, { left: wide ? '0px' : `${r.left - list.left}px`, top: `${top}px`, width: wide ? '100%' : `${r.width}px`, height: '3px' });
  }
  if (!dropLine.parentNode) els.fieldList.appendChild(dropLine);
}

function dropIndex() {
  return dropAt === null ? state.form.fields.length : dropAt;
}

function endDrag() {
  drag = null;
  dropAt = null;
  dropLine.remove();
  document.body.classList.remove('is-dragging');
  $$('.is-dragging', els.fieldList).forEach((c) => c.classList.remove('is-dragging'));
  const empty = els.fieldList.querySelector('.empty-sheet');
  if (empty) empty.classList.remove('is-target');
}

els.palette.addEventListener('click', (e) => {
  const item = e.target.closest('.pal-item');
  if (!item || state.mode !== 'build') return;
  addField(item.dataset.type);
});

/* ---------------- Events: inspector ---------------- */

els.inspector.addEventListener('input', (e) => {
  const t = e.target;
  const f = selectedField();

  if (t.dataset.formPath) {
    state.form[t.dataset.formPath] = t.value;
    if (t.dataset.formPath === 'title') els.formTitle.value = t.value;
    if (t.dataset.formPath === 'description') { els.formDesc.value = t.value; autosize(els.formDesc); }
    if (t.tagName === 'TEXTAREA') autosize(t);
    scheduleCommit();
    return;
  }

  if (!f) return;

  if (t.dataset.opt !== undefined) {
    const i = Number(t.dataset.opt);
    const lines = t.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (lines.length > 1) {
      // Pasted a list: one option per line.
      f.options.splice(i, 1, ...lines);
      commit();
      renderInspector();
      renderCanvas();
      return;
    }
    f.options[i] = t.value;
    renderCanvas();
    scheduleCommit();
    return;
  }

  if (t.dataset.path && t.dataset.kind !== 'bool') {
    let value = t.value;
    if (t.dataset.kind === 'number') value = value === '' ? undefined : Number(value);
    setPath(f, t.dataset.path, value);
    if (t.tagName === 'TEXTAREA') autosize(t);
    renderCanvas();
    // The "wrong format" message box only appears once a pattern exists.
    if (t.dataset.path === 'validation.pattern' && (!!value) !== !!els.inspector.querySelector('[data-path="validation.patternMessage"]')) {
      commit();
      keepFocus(() => renderInspector(), t.dataset.path);
      return;
    }
    scheduleCommit();
  }

  if (t.dataset.logic === 'value' && t.tagName === 'INPUT') {
    f.logic.value = t.value;
    renderCanvas();
    scheduleCommit();
  }
});

els.inspector.addEventListener('change', (e) => {
  const t = e.target;
  const f = selectedField();
  if (!f) return;

  if (t.dataset.kind === 'bool') {
    setPath(f, t.dataset.path, t.checked);
    commit();
    renderCanvas();
    return;
  }
  if (t.dataset.action === 'toggle-logic') {
    f.logic = t.checked ? { fieldId: '', operator: 'equals', value: '' } : null;
    commit();
    renderCanvas();
    keepFocus(() => renderInspector(), null, t.id);
    return;
  }
  if (t.dataset.logic && t.tagName === 'SELECT') {
    f.logic[t.dataset.logic] = t.value;
    if (t.dataset.logic === 'fieldId') f.logic.value = '';
    const op = OPERATORS.find((o) => o.id === f.logic.operator);
    if (op && !op.needsValue) f.logic.value = '';
    commit();
    renderCanvas();
    keepFocus(() => renderInspector(), null, null, `[data-logic="${t.dataset.logic}"]`);
  }
  if (t.dataset.kind === 'number' && t.dataset.path) commit();
});

els.inspector.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.tagName === 'INPUT') return;
  const f = selectedField();
  const a = btn.dataset.action;

  if (a === 'deselect') return selectField(null);
  if (a === 'close-sheet') return document.body.classList.remove('insp-open');
  if (a === 'clear-responses') { state.responses = []; return renderInspector(); }
  if (a === 'clear-form') {
    state.form.fields = [];
    state.selectedId = null;
    commit();
    renderAll();
    return toast('All fields cleared', { label: 'Undo', run: undo });
  }
  if (!f) return;

  if (a === 'duplicate-selected') return duplicateField(f.id);
  if (a === 'delete-selected') return deleteField(f.id);
  if (a === 'set') {
    setPath(f, btn.dataset.path, btn.dataset.value);
    commit();
    renderCanvas();
    return keepFocus(() => renderInspector(), null, null, `[data-value="${btn.dataset.value}"]`);
  }
  if (a === 'opt-add') {
    f.options.push(`Option ${f.options.length + 1}`);
    commit();
    renderCanvas();
    renderInspector();
    const inputs = $$('[data-opt]', els.inspector);
    const last = inputs[inputs.length - 1];
    if (last) { last.focus(); last.select(); }
    return;
  }
  const i = Number(btn.dataset.index);
  if (a === 'opt-remove') {
    f.options.splice(i, 1);
  } else if (a === 'opt-up' && i > 0) {
    [f.options[i - 1], f.options[i]] = [f.options[i], f.options[i - 1]];
  } else return;
  commit();
  renderCanvas();
  renderInspector();
});

// Pasting several lines into an option box adds one option per line.
els.inspector.addEventListener('paste', (e) => {
  if (e.target.dataset.opt === undefined) return;
  const text = (e.clipboardData || window.clipboardData).getData('text');
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (lines.length < 2) return;
  e.preventDefault();
  const f = selectedField();
  const i = Number(e.target.dataset.opt);
  f.options.splice(i, 1, ...lines);
  commit();
  renderCanvas();
  renderInspector();
  toast(`Added ${lines.length} options`);
});

// Pressing Enter in an option box adds the next option.
els.inspector.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.dataset.opt !== undefined) {
    e.preventDefault();
    const f = selectedField();
    const i = Number(e.target.dataset.opt);
    f.options.splice(i + 1, 0, '');
    commit();
    renderCanvas();
    renderInspector();
    const next = els.inspector.querySelector(`[data-opt="${i + 1}"]`);
    if (next) next.focus();
  }
});

// Re-rendering replaces the inspector's DOM; put focus back where the user was.
function keepFocus(fn, path, id, selector) {
  fn();
  let target = null;
  if (path) target = els.inspector.querySelector(`[data-path="${path}"]`);
  if (!target && id) target = document.getElementById(id);
  if (!target && selector) target = els.inspector.querySelector(selector);
  if (target) {
    target.focus();
    if (target.setSelectionRange && target.type === 'text') target.setSelectionRange(target.value.length, target.value.length);
  }
}

/* ---------------- Dialogs: templates, export, help ---------------- */

function openDialog(id) {
  const d = document.getElementById(id);
  if (!d.open) d.showModal();
}

$$('dialog').forEach((d) => {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
});

function renderTemplates() {
  $('#tplGrid').innerHTML = TEMPLATES.map((t) => {
    const sample = t.build();
    const q = sample.fields.filter((f) => !isLayout(f.type)).length;
    const pages = sample.fields.filter((f) => f.type === 'pagebreak').length + 1;
    const lines = sample.fields.filter((f) => !isLayout(f.type)).slice(0, 4);
    return `
      <button class="tpl" data-template="${t.id}">
        <span class="tpl-paper" aria-hidden="true">
          ${t.id === 'blank' ? '<span class="tpl-blank"></span>' : lines.map((f) => `<span class="tpl-line ${f.width === 'half' ? 'half' : ''}"><i></i><b></b></span>`).join('')}
        </span>
        <span class="tpl-name">${t.name}</span>
        <span class="tpl-summary">${t.summary}</span>
        <span class="tpl-meta">${t.id === 'blank' ? 'Empty' : `${q} questions${pages > 1 ? `, ${pages} pages` : ''}`}</span>
      </button>`;
  }).join('');
}

$('#tplGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-template]');
  if (!btn) return;
  const tpl = TEMPLATES.find((t) => t.id === btn.dataset.template);
  flushCommit();
  state.form = tpl.build();
  state.selectedId = null;
  commit();
  renderAll();
  $('#templatesDialog').close();
  toast(`Loaded “${tpl.name}”`, { label: 'Undo', run: undo });
});

let exportKind = 'json';

function exportJSON() {
  return JSON.stringify(state.form, null, 2);
}

function exportHTML() {
  const f = state.form;
  // "<" is escaped so the schema can never close the <script> tag early.
  const schema = JSON.stringify(f, null, 2).replace(/</g, '\\u003c');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(f.title || 'Form')}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500..800&family=Instrument+Sans:wght@400..700&display=swap" rel="stylesheet">
<style>
body{margin:0;min-height:100vh;background:#eeede4;padding:48px 16px;box-sizing:border-box}
.page{max-width:680px;margin:0 auto;background:#fff;padding:clamp(24px,5vw,48px);border-radius:6px;box-shadow:0 1px 0 #e3e2d6,0 24px 48px -28px rgba(38,40,36,.35)}
${FORM_RUNTIME_CSS.trim()}
</style>
</head>
<body>
<main class="page"><div id="form"></div></main>
<script>
/* Generated by Teaform. Replace onSubmit to send answers to your own backend. */
var schema = ${schema};
${formRuntime.toString()}
formRuntime(schema, document.getElementById('form'), {
  onSubmit: function (data) { console.log('Form response', data); }
});
<\/script>
</body>
</html>`;
}

function renderExport() {
  $$('[data-export]').forEach((b) => {
    b.classList.toggle('is-active', b.dataset.export === exportKind);
    b.setAttribute('aria-selected', String(b.dataset.export === exportKind));
  });
  $('#exportLead').textContent = exportKind === 'json'
    ? 'The form’s schema. Save it to edit later with Import, or render it in your own app.'
    : 'A single page that works on its own: validation, logic and steps included. Host it anywhere.';
  $('#exportCode').textContent = exportKind === 'json' ? exportJSON() : exportHTML();
}

$$('[data-export]').forEach((b) => b.addEventListener('click', () => { exportKind = b.dataset.export; renderExport(); }));

$('#copyExport').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#exportCode').textContent);
    toast('Copied to clipboard');
  } catch (e) {
    toast('Copy failed — select the code and copy it manually');
  }
});

$('#downloadExport').addEventListener('click', () => {
  const slug = (state.form.title || 'form').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'form';
  const isJson = exportKind === 'json';
  download(isJson ? exportJSON() : exportHTML(), `${slug}.${isJson ? 'json' : 'html'}`, isJson ? 'application/json' : 'text/html');
  toast('Downloaded');
});

function download(text, filename, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('#importBtn').addEventListener('click', () => $('#importInput').click());
$('#importInput').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const form = normalizeForm(JSON.parse(await file.text()));
    const skipped = form._skipped;
    delete form._skipped;
    flushCommit();
    state.form = form;
    state.selectedId = null;
    commit();
    renderAll();
    toast(skipped ? `Imported, ${skipped} unknown field${skipped > 1 ? 's' : ''} skipped` : `Imported “${form.title}”`, { label: 'Undo', run: undo });
  } catch (err) {
    toast(`Couldn’t import: ${err.message.includes('JSON') ? 'the file isn’t valid JSON.' : err.message}`);
  }
});

/* ---------------- Toast ---------------- */

let toastTimer = null;
function toast(message, action) {
  const t = els.toast;
  t.innerHTML = `<span>${esc(message)}</span>${action ? `<button class="toast-btn">${esc(action.label)}</button>` : ''}`;
  if (action) t.querySelector('button').addEventListener('click', () => { action.run(); hideToast(); });
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 5000 : 2200);
}
function hideToast() { els.toast.classList.remove('is-on'); }

/* ---------------- Theme ---------------- */

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* ignore */ }
  $('#themeBtn').innerHTML = icon(theme === 'dark' ? 'sun' : 'moon');
  $('#themeBtn').title = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
}

/* ---------------- Top bar + keyboard ---------------- */

$$('.mode-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
$$('.preview-bar [data-width]').forEach((b) => b.addEventListener('click', () => {
  state.previewWidth = b.dataset.width;
  $$('.preview-bar [data-width]').forEach((x) => {
    x.classList.toggle('is-active', x === b);
    x.setAttribute('aria-pressed', String(x === b));
  });
  els.previewSheet.classList.toggle('is-mobile', state.previewWidth === 'mobile');
}));

els.undoBtn.addEventListener('click', undo);
els.redoBtn.addEventListener('click', redo);
$('#templatesBtn').addEventListener('click', () => openDialog('templatesDialog'));
$('#templatesBtnSm').addEventListener('click', () => openDialog('templatesDialog'));
$('#exportBtn').addEventListener('click', () => { flushCommit(); renderExport(); openDialog('exportDialog'); });
$('#helpBtn').addEventListener('click', () => openDialog('helpDialog'));
$('#themeBtn').addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

document.addEventListener('keydown', (e) => {
  const mod = e.ctrlKey || e.metaKey;
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  if (document.querySelector('dialog[open]')) return;

  if (mod && e.key === 'Enter') {
    e.preventDefault();
    return setMode(state.mode === 'build' ? 'preview' : 'build');
  }
  if (typing || state.mode !== 'build') return;

  const key = e.key.toLowerCase();
  if (mod && key === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (mod && key === 'y') { e.preventDefault(); return redo(); }

  const f = selectedField();
  if (!f) return;
  if (mod && key === 'd') { e.preventDefault(); return duplicateField(f.id); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); return deleteField(f.id); }
  if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
    e.preventDefault();
    nudgeField(f.id, e.key === 'ArrowUp' ? -1 : 1);
    return selectField(f.id, { focusCard: true });
  }
  if (e.key === 'Escape') selectField(null);
});

window.addEventListener('resize', () => {
  if (!isMobile()) document.body.classList.remove('insp-open');
});

/* ---------------- Start ---------------- */

function init() {
  // The preview uses the same stylesheet that exported pages get.
  const runtimeStyle = document.createElement('style');
  runtimeStyle.id = 'form-runtime-css';
  runtimeStyle.textContent = FORM_RUNTIME_CSS;
  document.head.appendChild(runtimeStyle);

  els.undoBtn.innerHTML = icon('undo');
  els.redoBtn.innerHTML = icon('redo');
  $('#helpBtn').innerHTML = icon('keyboard');
  $$('[data-close]').forEach((b) => { b.innerHTML = icon('x'); });
  $('.preview-bar [data-width="desktop"]').innerHTML = `${icon('monitor')}<span>Desktop</span>`;
  $('.preview-bar [data-width="mobile"]').innerHTML = `${icon('mobile')}<span>Phone</span>`;
  setTheme(document.documentElement.dataset.theme || 'light');

  const saved = loadSaved();
  if (saved) delete saved._skipped;
  // First visit: open on a full example so there is something to explore.
  state.form = saved || TEMPLATES.find((t) => t.id === 'job').build();
  snapshot = JSON.stringify(state.form);
  if (!saved) persist();

  renderPalette();
  renderTemplates();
  renderAll();
  updateHistoryButtons();
}

init();
