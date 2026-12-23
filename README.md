<p align="center"><img src="assets/teaform-logo.png" alt="Teaform" width="320"></p>

# Teaform

**[Live demo → teaform.netlify.app](https://teaform.netlify.app/)**

A drag-and-drop form builder that runs entirely in the browser. You build a form on a sheet, set validation rules and show/hide conditions for each question, try it in a live preview, then export it as a JSON schema or as a standalone HTML page.

It uses plain HTML, CSS and JavaScript, with no frameworks, no dependencies and no build step.

[![The Teaform builder in Build mode: field types on the left, the job application form on the sheet in the middle, and form settings on the right](assets/screenshot-build.png)](https://teaform.netlify.app/)

## What it does

**Building a form**
- 14 field types: short answer, long answer, email, number, phone, date, file upload, dropdown, single choice, checkboxes, star rating, section title, text block and page break
- Add fields by dragging them from the left panel onto the sheet or by clicking them, then drag to reorder
- Fields can be full width or half width, so two fit side by side
- A settings panel for the selected field covers its question, placeholder, help text, options, rules and visibility
- Pasting a list into an option box adds one option per line

**Validation and logic**
- Required fields, min/max characters, number ranges, and min/max selections for checkboxes
- Custom formats using a regular expression, with your own error message
- Conditional visibility: show a field only when an earlier answer *is*, *is not*, *contains*, *is more than*, *is less than*, *is answered* or *is not answered*
- Page breaks split the form into steps with a progress bar

**Working with it**
- Preview mode runs the real form with validation, and has a phone-width view

  ![The job application form in Preview mode, showing step 1 of 3 with a progress bar, and the empty Test responses panel on the right](assets/screenshot-preview.png)

- A "Test responses" panel shows the data each preview submission would produce
- Undo/redo (up to 150 steps) and keyboard shortcuts
- The form autosaves to the browser's `localStorage`
- Five starter templates: blank sheet, job application, contact, event registration and customer feedback
- Export as a JSON schema, or as one self-contained HTML file with the validation, logic and steps built in
- Import a JSON schema, including the older format where the file is just an array of fields
- Light and dark themes, a responsive layout down to phone width, keyboard access, and support for reduced motion

## What it does not do

There is no backend, so be aware of these limits:

- **Responses are not stored anywhere.** Preview submissions only appear in the Test responses panel and are gone after a reload. The exported HTML page logs each submission to the browser console. To collect real answers, replace the `onSubmit` function in the exported file with a call to your own server.
- **File upload fields record only the file name**, not the file itself.
- **Forms are saved only in the current browser.** There are no accounts, no sharing links and no syncing between devices. Use Export/Import to move a form.

## How it works

The whole form is a single JSON object, called the **schema**, and every part of the interface is drawn from it:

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

`js/runtime.js` contains `formRuntime(schema, element, options)`, a self-contained function that turns a schema into a working form. The builder uses it for the preview, and the HTML export embeds its source code (`formRuntime.toString()`). That means the preview and the exported page run the same code and behave the same way.

## Project structure

```
index.html          page layout and dialogs
style.css           builder interface styles (light and dark themes)
script.js           builder app: state, history, rendering, drag and drop, import/export
js/fields.js        field types, icons, createField()
js/templates.js     starter templates
js/runtime.js       formRuntime() and the form CSS shared by the preview and the export
assets/mark.svg     logo mark (top bar and favicon)
assets/teaform-logo.png  full logo
assets/screenshot-build.png    README screenshot of Build mode
assets/screenshot-preview.png  README screenshot of Preview mode
```

## Run it

Try it online at [teaform.netlify.app](https://teaform.netlify.app/).

To run it locally, clone the repository and open `index.html` in a browser. There is nothing to install. The fonts load from Google Fonts, so without an internet connection the page falls back to system fonts.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl + Z / Ctrl + Shift + Z (or Ctrl + Y) | Undo / redo |
| Ctrl + D | Duplicate the selected field |
| Delete / Backspace | Remove the selected field |
| Alt + ↑ / ↓ | Move the selected field |
| Ctrl + Enter | Switch between Build and Preview |
| Esc | Deselect and show form settings |

## Possible next steps

- A Node.js/Express/MongoDB backend to save forms and collect responses
- Shareable public links and a dashboard for responses
- Real file uploads
