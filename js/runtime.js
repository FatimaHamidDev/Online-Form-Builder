/* ==========================================================
   Form runtime — turns a form schema (JSON) into a real,
   fillable form: pages, validation, conditional logic.

   IMPORTANT: formRuntime() must stay fully self-contained
   (no outside variables). The builder embeds its source code
   into exported HTML pages with formRuntime.toString(), so
   the exported form works on its own, without this app.
   ========================================================== */

function formRuntime(schema, root, options) {
  options = options || {};
  var doc = root.ownerDocument;
  var LAYOUT = ['heading', 'paragraph', 'pagebreak'];
  var fields = (schema.fields || []).slice();
  var values = {};
  var touched = {};
  var current = 0;

  function el(tag, cls, text) {
    var e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    return e;
  }
  function isEmpty(v) {
    return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
  }
  function byId(id) {
    for (var i = 0; i < fields.length; i++) if (fields[i].id === id) return fields[i];
    return null;
  }

  // ---- split fields into pages at every page break ----
  var pages = [{ title: '', fields: [] }];
  fields.forEach(function (f) {
    if (f.type === 'pagebreak') pages.push({ title: f.label || '', fields: [] });
    else pages[pages.length - 1].fields.push(f);
  });
  pages = pages.filter(function (p) { return p.fields.length; });
  if (!pages.length) pages = [{ title: '', fields: [] }];

  // ---- conditional logic ----
  function isVisible(f, seen) {
    if (!f.logic || !f.logic.fieldId) return true;
    var src = byId(f.logic.fieldId);
    if (!src) return true;
    seen = seen || {};
    if (seen[f.id]) return true; // guard against loops
    seen[f.id] = true;
    var v = isVisible(src, seen) ? values[src.id] : undefined;
    var target = String(f.logic.value == null ? '' : f.logic.value).trim().toLowerCase();
    var list = Array.isArray(v) ? v.map(function (x) { return String(x).toLowerCase(); }) : null;
    var str = isEmpty(v) ? '' : String(v).toLowerCase();
    switch (f.logic.operator) {
      case 'equals': return list ? list.indexOf(target) > -1 : str === target;
      case 'not_equals': return list ? list.indexOf(target) === -1 : str !== target;
      case 'contains': return list ? list.indexOf(target) > -1 : str.indexOf(target) > -1;
      case 'is_filled': return !isEmpty(v);
      case 'is_empty': return isEmpty(v);
      case 'greater_than': return !isEmpty(v) && Number(v) > Number(target);
      case 'less_than': return !isEmpty(v) && Number(v) < Number(target);
      default: return true;
    }
  }

  // ---- validation ----
  function validate(f) {
    if (LAYOUT.indexOf(f.type) > -1 || !isVisible(f)) return '';
    var v = values[f.id];
    var rules = f.validation || {};
    if (isEmpty(v)) {
      if (!f.required) return '';
      if (f.type === 'checkbox') return 'Choose at least one option.';
      if (f.type === 'file') return 'Attach a file to continue.';
      if (f.type === 'rating') return 'Choose a rating.';
      if (f.type === 'select' || f.type === 'radio') return 'Choose an option.';
      return 'This field is required.';
    }
    if (f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Enter an email address like name@example.com.';
    if (f.type === 'phone' && !/^\+?[\d\s()-]{7,20}$/.test(v)) return 'Enter a phone number using digits, spaces and +.';
    if (f.type === 'number') {
      var n = Number(v);
      if (isNaN(n)) return 'Enter a number.';
      if (rules.min !== undefined && rules.min !== '' && n < Number(rules.min)) return 'Enter ' + rules.min + ' or more.';
      if (rules.max !== undefined && rules.max !== '' && n > Number(rules.max)) return 'Enter ' + rules.max + ' or less.';
    }
    if (typeof v === 'string') {
      if (rules.minLength && v.length < Number(rules.minLength)) return 'Use at least ' + rules.minLength + ' characters (' + v.length + ' so far).';
      if (rules.maxLength && v.length > Number(rules.maxLength)) return 'Use ' + rules.maxLength + ' characters or fewer.';
      if (rules.pattern) {
        try {
          if (!new RegExp(rules.pattern).test(v)) return rules.patternMessage || 'This doesn’t match the expected format.';
        } catch (e) { /* an invalid pattern is ignored */ }
      }
    }
    if (f.type === 'checkbox' && Array.isArray(v)) {
      if (rules.minChoices && v.length < Number(rules.minChoices)) return 'Choose at least ' + rules.minChoices + '.';
      if (rules.maxChoices && v.length > Number(rules.maxChoices)) return 'Choose no more than ' + rules.maxChoices + '.';
    }
    return '';
  }

  // ---- build the DOM ----
  root.innerHTML = '';
  root.classList.add('fr-root');
  var form = el('form', 'fr-form');
  form.noValidate = true;
  form.setAttribute('aria-label', schema.title || 'Form');

  var head = el('header', 'fr-head');
  head.appendChild(el('h2', 'fr-title', schema.title || 'Untitled form'));
  if (schema.description) head.appendChild(el('p', 'fr-desc', schema.description));
  form.appendChild(head);

  var progress = null;
  if (pages.length > 1) {
    progress = el('div', 'fr-progress');
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-valuemin', '1');
    progress.setAttribute('aria-valuemax', String(pages.length));
    var track = el('div', 'fr-steps');
    pages.forEach(function () { track.appendChild(el('span', 'fr-step')); });
    progress.appendChild(track);
    progress.appendChild(el('p', 'fr-step-label'));
    form.appendChild(progress);
  }

  var wrappers = {};
  var pageEls = pages.map(function (page) {
    var pageEl = el('div', 'fr-page');
    page.fields.forEach(function (f) {
      var w = renderField(f);
      wrappers[f.id] = w;
      pageEl.appendChild(w);
    });
    form.appendChild(pageEl);
    return pageEl;
  });

  var nav = el('div', 'fr-nav');
  var backBtn = el('button', 'fr-btn fr-btn-ghost', 'Back');
  backBtn.type = 'button';
  var nextBtn = el('button', 'fr-btn fr-btn-primary', 'Next');
  nextBtn.type = 'button';
  var submitBtn = el('button', 'fr-btn fr-btn-primary', schema.submitLabel || 'Submit');
  submitBtn.type = 'submit';
  nav.appendChild(backBtn);
  nav.appendChild(el('span', 'fr-spacer'));
  nav.appendChild(nextBtn);
  nav.appendChild(submitBtn);
  form.appendChild(nav);
  root.appendChild(form);

  function renderField(f) {
    var w = el('div', 'fr-field fr-' + f.type + (f.width === 'half' ? ' fr-half' : ''));
    w.dataset.id = f.id;
    var inputId = 'fr-' + f.id;
    var helpId = inputId + '-help';
    var errId = inputId + '-err';

    if (f.type === 'heading') {
      w.appendChild(el('h3', 'fr-section', f.label));
      if (f.help) w.appendChild(el('p', 'fr-help', f.help));
      return w;
    }
    if (f.type === 'paragraph') {
      w.appendChild(el('p', 'fr-text', f.label));
      return w;
    }

    var group = ['radio', 'checkbox', 'rating'].indexOf(f.type) > -1;
    var label = el(group ? 'p' : 'label', 'fr-label', f.label || 'Untitled question');
    label.id = inputId + '-label';
    if (!group) label.htmlFor = inputId;
    if (f.required) {
      var req = el('span', 'fr-req', '*');
      req.setAttribute('aria-hidden', 'true');
      label.appendChild(req);
    }
    w.appendChild(label);
    if (f.help) {
      var help = el('p', 'fr-help', f.help);
      help.id = helpId;
      w.appendChild(help);
    }

    var describedBy = (f.help ? helpId + ' ' : '') + errId;
    var control;

    function set(v) {
      values[f.id] = v;
      onChange(f);
    }

    if (f.type === 'textarea') {
      control = el('textarea', 'fr-input');
      control.rows = 4;
    } else if (f.type === 'select') {
      control = el('select', 'fr-input');
      var ph = el('option', '', f.placeholder || 'Choose…');
      ph.value = '';
      control.appendChild(ph);
      (f.options || []).forEach(function (o) {
        var opt = el('option', '', o);
        opt.value = o;
        control.appendChild(opt);
      });
    } else if (f.type === 'radio' || f.type === 'checkbox') {
      control = el('div', 'fr-choices');
      control.setAttribute('role', f.type === 'radio' ? 'radiogroup' : 'group');
      (f.options || []).forEach(function (o, i) {
        var lab = el('label', 'fr-choice');
        var inp = el('input');
        inp.type = f.type;
        inp.name = inputId;
        inp.value = o;
        inp.id = inputId + '-' + i;
        lab.appendChild(inp);
        lab.appendChild(el('span', 'fr-mark'));
        lab.appendChild(el('span', 'fr-choice-text', o));
        control.appendChild(lab);
      });
      control.addEventListener('change', function () {
        if (f.type === 'radio') {
          var c = control.querySelector('input:checked');
          set(c ? c.value : '');
        } else {
          set(Array.prototype.map.call(control.querySelectorAll('input:checked'), function (i) { return i.value; }));
        }
        touched[f.id] = true;
      });
    } else if (f.type === 'rating') {
      control = el('div', 'fr-stars');
      control.setAttribute('role', 'radiogroup');
      var scale = Number(f.scale) || 5;
      for (var s = 1; s <= scale; s++) {
        (function (s) {
          var lab = el('label', 'fr-star');
          var inp = el('input');
          inp.type = 'radio';
          inp.name = inputId;
          inp.value = String(s);
          inp.setAttribute('aria-label', s + ' of ' + scale);
          lab.appendChild(inp);
          lab.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8Z"/></svg>');
          lab.addEventListener('mouseenter', function () { paintStars(control, s); });
          control.appendChild(lab);
        })(s);
      }
      control.addEventListener('mouseleave', function () { paintStars(control, Number(values[f.id] || 0)); });
      control.addEventListener('change', function () {
        var c = control.querySelector('input:checked');
        set(c ? c.value : '');
        paintStars(control, Number(values[f.id] || 0));
        touched[f.id] = true;
      });
    } else if (f.type === 'file') {
      control = el('label', 'fr-file');
      var finp = el('input');
      finp.type = 'file';
      finp.id = inputId;
      if (f.accept) finp.accept = f.accept;
      var fname = el('span', 'fr-file-name', 'Choose a file');
      control.appendChild(finp);
      control.appendChild(el('span', 'fr-file-btn', 'Browse'));
      control.appendChild(fname);
      finp.addEventListener('change', function () {
        var file = finp.files && finp.files[0];
        fname.textContent = file ? file.name : 'Choose a file';
        control.classList.toggle('has-file', !!file);
        set(file ? file.name : '');
        touched[f.id] = true;
      });
    } else {
      control = el('input', 'fr-input');
      control.type = { email: 'email', number: 'number', phone: 'tel', date: 'date' }[f.type] || 'text';
      if (f.type === 'number') {
        if (f.validation && f.validation.min !== undefined && f.validation.min !== '') control.min = f.validation.min;
        if (f.validation && f.validation.max !== undefined && f.validation.max !== '') control.max = f.validation.max;
      }
      if (f.type === 'email') control.autocomplete = 'email';
      if (f.type === 'phone') control.autocomplete = 'tel';
    }

    if (control.classList.contains('fr-input')) {
      control.id = inputId;
      if (f.placeholder && f.type !== 'select') control.placeholder = f.placeholder;
      control.addEventListener('input', function () { set(control.value); });
      control.addEventListener('blur', function () {
        touched[f.id] = true;
        showError(f);
      });
    }
    if (f.required) control.setAttribute('aria-required', 'true');
    control.setAttribute('aria-describedby', describedBy.trim());
    if (group) control.setAttribute('aria-labelledby', label.id);
    w.appendChild(control);

    var max = f.validation && f.validation.maxLength;
    if (max && (f.type === 'textarea' || f.type === 'text')) {
      var counter = el('span', 'fr-count', '0 / ' + max);
      w.appendChild(counter);
      control.addEventListener('input', function () {
        counter.textContent = control.value.length + ' / ' + max;
        counter.classList.toggle('is-over', control.value.length > Number(max));
      });
    }

    var err = el('p', 'fr-error');
    err.id = errId;
    err.setAttribute('aria-live', 'polite');
    w.appendChild(err);
    return w;
  }

  function paintStars(group, n) {
    Array.prototype.forEach.call(group.children, function (star, i) {
      star.classList.toggle('is-on', i < n);
    });
  }

  function showError(f) {
    var w = wrappers[f.id];
    if (!w) return '';
    var msg = validate(f);
    var err = w.querySelector('.fr-error');
    if (err) err.textContent = msg;
    w.classList.toggle('has-error', !!msg);
    var ctl = w.querySelector('.fr-input, .fr-choices, .fr-stars, .fr-file input');
    if (ctl) ctl.setAttribute('aria-invalid', msg ? 'true' : 'false');
    return msg;
  }

  function onChange(f) {
    updateVisibility();
    if (touched[f.id] || wrappers[f.id].classList.contains('has-error')) showError(f);
  }

  function updateVisibility() {
    fields.forEach(function (f) {
      var w = wrappers[f.id];
      if (!w) return;
      var show = isVisible(f);
      if (w.hidden === show) {
        w.hidden = !show;
        if (show) {
          w.classList.remove('fr-appear');
          void w.offsetWidth;
          w.classList.add('fr-appear');
        }
      }
    });
  }

  function validatePage(index) {
    var firstBad = null;
    pages[index].fields.forEach(function (f) {
      touched[f.id] = true;
      if (showError(f) && !firstBad) firstBad = f;
    });
    if (firstBad) {
      var target = wrappers[firstBad.id].querySelector('input, textarea, select');
      if (target) target.focus();
      return false;
    }
    return true;
  }

  function showPage(index) {
    current = index;
    pageEls.forEach(function (p, i) { p.hidden = i !== index; });
    var last = index === pages.length - 1;
    backBtn.hidden = index === 0;
    nextBtn.hidden = last;
    submitBtn.hidden = !last;
    if (progress) {
      Array.prototype.forEach.call(progress.querySelectorAll('.fr-step'), function (s, i) {
        s.classList.toggle('is-done', i < index);
        s.classList.toggle('is-current', i === index);
      });
      var title = pages[index].title;
      progress.querySelector('.fr-step-label').textContent =
        'Step ' + (index + 1) + ' of ' + pages.length + (title ? ': ' + title : '');
      progress.setAttribute('aria-valuenow', String(index + 1));
    }
  }

  backBtn.addEventListener('click', function () {
    if (current > 0) { showPage(current - 1); head.scrollIntoView({ block: 'nearest' }); }
  });
  nextBtn.addEventListener('click', function () {
    if (validatePage(current)) { showPage(current + 1); head.scrollIntoView({ block: 'nearest' }); }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    for (var i = 0; i < pages.length; i++) {
      if (!validatePage(i)) { showPage(i); return; }
    }
    var data = {};
    fields.forEach(function (f) {
      if (LAYOUT.indexOf(f.type) > -1 || !isVisible(f)) return;
      var v = values[f.id];
      data[f.label || f.id] = isEmpty(v) ? null : v;
    });
    if (typeof options.onSubmit === 'function') options.onSubmit(data);
    showSuccess();
  });

  function showSuccess() {
    form.hidden = true;
    var done = el('div', 'fr-done');
    done.setAttribute('role', 'status');
    done.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>');
    done.appendChild(el('h2', 'fr-title', schema.successMessage || 'Thanks — your response has been recorded.'));
    var again = el('button', 'fr-btn fr-btn-ghost', 'Fill in again');
    again.type = 'button';
    again.addEventListener('click', function () { formRuntime(schema, root, options); });
    done.appendChild(again);
    root.appendChild(done);
    again.focus();
  }

  updateVisibility();
  showPage(0);

  if (!fields.filter(function (f) { return f.type !== 'pagebreak'; }).length) {
    var empty = el('p', 'fr-empty', 'This form has no questions yet.');
    pageEls[0].appendChild(empty);
    nav.hidden = true;
  }
  return { values: values };
}

/* Styles for the rendered form. Shared by the live preview
   and by exported HTML pages, so there is one source of truth. */
const FORM_RUNTIME_CSS = `
.fr-root{--fr-ink:#262824;--fr-soft:#63675d;--fr-rule:#e3e2d6;--fr-field:#f6f6f0;--fr-accent:#4f7f44;--fr-on-accent:#fff;--fr-danger:#c9302c;--fr-mark:#e8b04f;--fr-font:"Instrument Sans",system-ui,sans-serif;--fr-display:"Bricolage Grotesque","Instrument Sans",system-ui,sans-serif;color:var(--fr-ink);font-family:var(--fr-font);font-size:16px;line-height:1.5}
.fr-root *{box-sizing:border-box}
.fr-form{display:flex;flex-direction:column;gap:28px}
.fr-head{display:flex;flex-direction:column;gap:6px}
.fr-title{font-family:var(--fr-display);font-size:clamp(1.7rem,3.2vw,2.3rem);line-height:1.08;letter-spacing:-.02em;font-weight:700;margin:0}
.fr-desc{margin:0;color:var(--fr-soft);max-width:60ch}
.fr-progress{display:flex;flex-direction:column;gap:8px}
.fr-steps{display:flex;gap:6px}
.fr-step{flex:1;height:5px;border-radius:3px;background:var(--fr-rule);transition:background .3s}
.fr-step.is-done{background:var(--fr-accent)}
.fr-step.is-current{background:linear-gradient(90deg,var(--fr-accent) 50%,var(--fr-rule) 50%)}
.fr-step-label{margin:0;font-size:.85rem;color:var(--fr-soft)}
.fr-page{display:grid;grid-template-columns:1fr 1fr;gap:22px 18px}
.fr-page[hidden]{display:none}
.fr-field{grid-column:1/-1;display:flex;flex-direction:column;gap:6px;min-width:0}
.fr-field[hidden]{display:none}
.fr-half{grid-column:span 1}
.fr-appear{animation:fr-in .35s ease}
@keyframes fr-in{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
.fr-section{font-family:var(--fr-display);font-size:1.25rem;font-weight:650;letter-spacing:-.01em;margin:8px 0 0}
.fr-text{margin:0;color:var(--fr-soft);max-width:62ch}
.fr-label{font-weight:600;margin:0;font-size:.97rem}
.fr-req{color:var(--fr-danger);margin-left:3px}
.fr-help{margin:-2px 0 2px;font-size:.87rem;color:var(--fr-soft)}
.fr-input{font:inherit;color:inherit;width:100%;padding:11px 13px;border:1.5px solid var(--fr-rule);background:var(--fr-field);border-radius:8px;transition:border-color .15s,box-shadow .15s,background .15s}
.fr-input::placeholder{color:var(--fr-soft);opacity:.7}
.fr-input:hover{border-color:color-mix(in srgb,var(--fr-accent) 35%,var(--fr-rule))}
.fr-input:focus{outline:none;border-color:var(--fr-accent);background:transparent;box-shadow:0 0 0 3px color-mix(in srgb,var(--fr-accent) 18%,transparent)}
textarea.fr-input{resize:vertical;min-height:104px}
select.fr-input{appearance:none;background-image:linear-gradient(45deg,transparent 50%,currentColor 50%),linear-gradient(135deg,currentColor 50%,transparent 50%);background-position:calc(100% - 18px) 52%,calc(100% - 13px) 52%;background-size:5px 5px;background-repeat:no-repeat;padding-right:36px}
.fr-choices{display:flex;flex-direction:column;gap:8px}
.fr-choice{display:flex;align-items:center;gap:11px;padding:10px 13px;border:1.5px solid var(--fr-rule);border-radius:8px;cursor:pointer;transition:border-color .15s,background .15s}
.fr-choice:hover{border-color:color-mix(in srgb,var(--fr-accent) 40%,var(--fr-rule))}
.fr-choice input{position:absolute;opacity:0;pointer-events:none}
.fr-mark{width:18px;height:18px;flex:none;border:1.5px solid var(--fr-soft);border-radius:50%;display:grid;place-items:center;transition:all .15s}
.fr-checkbox .fr-mark{border-radius:5px}
.fr-choice input:checked~.fr-mark{border-color:var(--fr-accent);background:var(--fr-accent);box-shadow:inset 0 0 0 3px var(--fr-on-accent)}
.fr-checkbox .fr-choice input:checked~.fr-mark{box-shadow:none;background:var(--fr-accent) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m5 12.5 4.5 4.5L19 7.5'/%3E%3C/svg%3E") center/13px no-repeat}
.fr-choice:has(input:checked){border-color:var(--fr-accent);background:color-mix(in srgb,var(--fr-accent) 6%,transparent)}
.fr-choice:has(input:focus-visible){outline:2px solid var(--fr-accent);outline-offset:2px}
.fr-stars{display:flex;gap:4px}
.fr-star{cursor:pointer;padding:2px;border-radius:6px}
.fr-star input{position:absolute;opacity:0;pointer-events:none}
.fr-star svg{width:34px;height:34px;fill:transparent;stroke:var(--fr-soft);stroke-width:1.4;stroke-linejoin:round;transition:fill .12s,stroke .12s,transform .12s}
.fr-star.is-on svg{fill:var(--fr-mark);stroke:color-mix(in srgb,var(--fr-mark) 50%,#000)}
.fr-star:hover svg{transform:scale(1.08)}
.fr-star:has(input:focus-visible){outline:2px solid var(--fr-accent)}
.fr-file{position:relative;display:flex;align-items:center;gap:12px;padding:10px;border:1.5px dashed var(--fr-rule);border-radius:8px;cursor:pointer;transition:border-color .15s}
.fr-file:hover,.fr-file:focus-within{border-color:var(--fr-accent)}
.fr-file input{position:absolute;inset:0;opacity:0;cursor:pointer}
.fr-file-btn{padding:6px 12px;border-radius:6px;background:var(--fr-field);border:1px solid var(--fr-rule);font-weight:600;font-size:.9rem}
.fr-file-name{color:var(--fr-soft);font-size:.92rem;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fr-file.has-file .fr-file-name{color:var(--fr-ink)}
.fr-count{align-self:flex-end;font-size:.8rem;color:var(--fr-soft);font-variant-numeric:tabular-nums}
.fr-count.is-over{color:var(--fr-danger)}
.fr-error{margin:0;font-size:.87rem;color:var(--fr-danger);min-height:0}
.fr-error:empty{display:none}
.has-error .fr-input,.has-error .fr-choice,.has-error .fr-file{border-color:var(--fr-danger)}
.fr-nav{display:flex;align-items:center;gap:10px;padding-top:6px}
.fr-nav [hidden]{display:none}
.fr-spacer{flex:1}
.fr-btn{font:inherit;font-weight:600;padding:11px 20px;border-radius:8px;border:1.5px solid transparent;cursor:pointer;transition:transform .12s,background .15s,box-shadow .15s}
.fr-btn:active{transform:translateY(1px)}
.fr-btn:focus-visible{outline:2px solid var(--fr-accent);outline-offset:2px}
.fr-btn-primary{background:var(--fr-accent);color:var(--fr-on-accent);box-shadow:0 2px 0 color-mix(in srgb,var(--fr-accent) 55%,#000)}
.fr-btn-primary:hover{background:color-mix(in srgb,var(--fr-accent) 88%,#000)}
.fr-btn-ghost{background:transparent;color:var(--fr-ink);border-color:var(--fr-rule)}
.fr-btn-ghost:hover{border-color:var(--fr-ink)}
.fr-done{display:flex;flex-direction:column;align-items:flex-start;gap:18px;padding:30px 0;animation:fr-in .4s ease}
.fr-done svg{width:52px;height:52px;padding:12px;border-radius:50%;background:var(--fr-mark);fill:none;stroke:#2a1a10;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
.fr-empty{grid-column:1/-1;color:var(--fr-soft);margin:0}
@media (max-width:560px){.fr-half{grid-column:1/-1}}
@media (prefers-reduced-motion:reduce){.fr-root *{animation:none!important;transition:none!important}}
`;
