# Inkform — a drag-and-drop form builder

Build a form by dragging fields onto a sheet, set rules and conditions for each question, try it out in a live preview, then export it as JSON or as a standalone HTML page that works anywhere.

Built with plain HTML, CSS and JavaScript — no frameworks, no build step.

## Features

**Building**
- 14 field types: short and long answer, email, number, phone, date, file upload, dropdown, single choice, checkboxes, star rating, section title, text block and page break
- Drag fields from the side panel onto the sheet, or click to add them; drag to reorder
- Side-by-side layout with full or half-width fields
- Settings panel for each field: question, placeholder, help text, options, rules and visibility
- Paste a list into an option box to add one option per line

**Rules and logic**
- Required fields, character limits, number ranges, min/max choices
- Custom formats with regular expressions and your own error message
- Conditional logic: show a question only when an earlier answer *is*, *is not*, *contains*, *is more/less than*, or *is (not) answered*
- Multi-step forms: page breaks split the form into steps with a progress bar

**Workflow**
- Live preview with real validation, plus a phone-width view
- Test responses panel that shows exactly what data the form collects
- Undo/redo (150 steps), keyboard shortcuts, autosave to localStorage
- Five starter templates (job application, contact, event registration, customer feedback, blank)
- Export the schema as JSON, or as a self-contained HTML page with validation, logic and steps built in
- Import JSON (including files exported from the first version of this project)
- Light and dark themes, responsive down to phone screens, keyboard accessible, respects reduced motion

## How it works

The whole form is one JSON object — the **schema**. Every part of the interface is drawn from it:

```
user action ──▶ update state.form ──▶ commit()  ──▶ history snapshot + localStorage
                                          │
                                          ▼
                    renderCanvas() · renderInspector() · renderPreview()
```

A field in the schema looks like this:

```json
{
  "id": "f_k3j9x1",
  "type": "text",
  "label": "Which role do you have in mind?",
  "required": true,
  "width": "full",
  "validation": { "minLength": 2 },
  "logic": { "fieldId": "f_a81b2c", "operator": "equals", "value": "Other" }
}
```

`js/runtime.js` contains `formRuntime(schema, element)`, a self-contained function that turns a schema into a working form. The builder uses it for the preview, and the HTML export embeds its source code (`formRuntime.toString()`), so the live preview and the exported page behave identically.

## Project structure

```
index.html        page layout and dialogs
style.css         builder interface styles (light + dark)
script.js         builder app: state, history, rendering, drag and drop, import/export
js/fields.js      field types, icons, createField()
js/templates.js   starter templates
js/runtime.js     formRuntime() + shared form CSS (used by preview and export)
```

## Run it

Open `index.html` in a browser. Nothing to install.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl + Z / Ctrl + Shift + Z | Undo / redo |
| Ctrl + D | Duplicate the selected field |
| Delete | Remove the selected field |
| Alt + ↑ / ↓ | Move the selected field |
| Ctrl + Enter | Switch between Build and Preview |
| Esc | Deselect |

## Ideas for later

- Save forms and collect responses with a backend (Node.js, Express, MongoDB)
- Shareable public links and a responses dashboard
- Generate a form from a plain-language description with an LLM
