# Document templates

Upload PowerPoint and Word files in Settings → Document templates, then choose what each is used for ("Use for: Proposal"). When the app makes that kind of document in that format, it fills your file and keeps its design. Without a bound template it uses its own layout. PDF and Excel always use the app's layout.

Put these fields in the file (double curly brackets, any text style):

| Field | Becomes |
| - | - |
| `{{company}}`, `{{title}}`, `{{subtitle}}` | client, document title, subject |
| `{{reference}}`, `{{date}}`, `{{stage}}`, `{{prepared_by}}` / `{{owner}}` | the lines under the title |
| `{{section:objectives}}` | the text of the section headed "Objectives" (lower case, spaces become `_`) |
| `{{section_title}}` and `{{section_text}}` | PowerPoint: a slide holding these is repeated once per section |
| `{{sections}}` | Word: every section, heading then text |

"Check fields" next to a template lists the fields it contains. Fields with no value are left empty. If a template cannot be read, the app falls back to its own layout. The engine is `src/docs/fromTemplate.js`.
