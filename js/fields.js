/* ==========================================================
   Field registry — every field type the builder knows about.
   The form itself is plain JSON (the "schema"); this file
   describes how each type is named, grouped and created.
   ========================================================== */

const ICON_PATHS = {
  // field types
  text: '<path d="M4 8h16M4 13h10"/><path d="M4 18h6"/>',
  textarea: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M7 9h10M7 13h10M7 17h5"/>',
  email: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6 8.5-6"/>',
  number: '<path d="M9 4 7 20M17 4l-2 16M4.5 9h15M3.5 15h15"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4-2 1.3a10 10 0 0 0 6.2 6.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2Z"/>',
  date: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  select: '<rect x="3.5" y="6" width="17" height="12" rx="2"/><path d="m14 11 2 2 2-2"/><path d="M7 12h4"/>',
  radio: '<circle cx="7" cy="8" r="2.6"/><circle cx="7" cy="8" r=".6" fill="currentColor"/><circle cx="7" cy="16.5" r="2.6"/><path d="M12.5 8H20M12.5 16.5H20"/>',
  checkbox: '<rect x="4" y="5" width="5.5" height="5.5" rx="1.2"/><path d="m5.3 7.8 1.2 1.2 2-2.2"/><rect x="4" y="13.5" width="5.5" height="5.5" rx="1.2"/><path d="M13 8h7M13 16.3h7"/>',
  rating: '<path d="m12 3.8 2.5 5.1 5.6.8-4 4 .9 5.6-5-2.7-5 2.7.9-5.6-4-4 5.6-.8Z"/>',
  file: '<path d="M13.5 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9Z"/><path d="M13.5 3.5V9H19M12 17v-5M9.5 14.3 12 12l2.5 2.3"/>',
  heading: '<path d="M6 5v14M18 5v14M6 12h12"/>',
  paragraph: '<path d="M4 6h16M4 10.5h16M4 15h16M4 19.5h9"/>',
  pagebreak: '<path d="M5 3.5v5h14v-5M5 20.5v-5h14v5"/><path d="M3 12h2.5M8 12h2.5M13.5 12H16M18.5 12H21"/>',
  // interface
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
  up: '<path d="m6 14 6-6 6 6"/>',
  down: '<path d="m6 10 6 6 6-6"/>',
  grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5Z"/>',
  download: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  upload: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6 10h.01M9.5 10h.01M13 10h.01M16.5 10h.01M8 14.5h8"/>',
  layout: '<rect x="3.5" y="4" width="17" height="16" rx="2"/><path d="M3.5 9h17M10 9v11"/>',
  logic: '<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="12" r="2.2"/><path d="M8.2 6H11a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h.8M8.2 18H11a2 2 0 0 0 2-2v-2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  monitor: '<rect x="3" y="4.5" width="18" height="12" rx="2"/><path d="M9 20h6M12 16.5V20"/>',
  mobile: '<rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  pen: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16Z"/><path d="m13.5 6.5 4 4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/>',
  inbox: '<path d="M3.5 13.5 6 5h12l2.5 8.5v5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5Z"/><path d="M3.5 13.5H9l1 2h4l1-2h5.5"/>',
};

function icon(name, extraClass = '') {
  return `<svg class="ico ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

const FIELD_GROUPS = [
  { id: 'input', name: 'Ask for text' },
  { id: 'choice', name: 'Offer choices' },
  { id: 'layout', name: 'Shape the form' },
];

const FIELD_TYPES = {
  text:      { name: 'Short answer',  group: 'input',  blurb: 'A single line of text' },
  textarea:  { name: 'Long answer',   group: 'input',  blurb: 'Several lines of text' },
  email:     { name: 'Email',         group: 'input',  blurb: 'Checked for a valid address' },
  number:    { name: 'Number',        group: 'input',  blurb: 'With optional min and max' },
  phone:     { name: 'Phone',         group: 'input',  blurb: 'Digits, spaces and +' },
  date:      { name: 'Date',          group: 'input',  blurb: 'A calendar picker' },
  file:      { name: 'File upload',   group: 'input',  blurb: 'One file from their device' },
  select:    { name: 'Dropdown',      group: 'choice', blurb: 'Pick one from a list' },
  radio:     { name: 'Single choice', group: 'choice', blurb: 'Pick one, all visible' },
  checkbox:  { name: 'Checkboxes',    group: 'choice', blurb: 'Pick any number' },
  rating:    { name: 'Rating',        group: 'choice', blurb: 'One to five stars' },
  heading:   { name: 'Section title', group: 'layout', blurb: 'Group the questions below' },
  paragraph: { name: 'Text block',    group: 'layout', blurb: 'Instructions or context' },
  pagebreak: { name: 'Page break',    group: 'layout', blurb: 'Split into steps' },
};

const CHOICE_TYPES = ['select', 'radio', 'checkbox'];
const LAYOUT_TYPES = ['heading', 'paragraph', 'pagebreak'];
const TEXT_TYPES = ['text', 'textarea', 'email', 'phone'];
const PLACEHOLDER_TYPES = ['text', 'textarea', 'email', 'number', 'phone'];

function uid() {
  return 'f_' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-3);
}

const isLayout = (type) => LAYOUT_TYPES.includes(type);
const isChoice = (type) => CHOICE_TYPES.includes(type);

function createField(type, overrides = {}) {
  const base = {
    id: uid(),
    type,
    label: FIELD_TYPES[type] ? FIELD_TYPES[type].name : 'Field',
    placeholder: '',
    help: '',
    required: false,
    width: 'full',
    options: [],
    validation: {},
    logic: null,
  };

  if (isChoice(type)) base.options = ['First option', 'Second option', 'Third option'];
  if (type === 'heading') { base.label = 'New section'; base.help = ''; }
  if (type === 'paragraph') base.label = 'Add some context or instructions for this part of the form.';
  if (type === 'pagebreak') base.label = 'Next page';
  if (type === 'rating') base.scale = 5;
  if (type === 'email') base.placeholder = 'name@example.com';

  return { ...base, ...overrides, validation: { ...(overrides.validation || {}) } };
}

function createForm(overrides = {}) {
  return {
    title: 'Untitled form',
    description: '',
    submitLabel: 'Send response',
    successMessage: 'Thanks — your response has been recorded.',
    fields: [],
    ...overrides,
  };
}
