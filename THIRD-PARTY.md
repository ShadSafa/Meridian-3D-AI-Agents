# Third-party components

The Software (see [LICENSE](LICENSE)) uses the open-source components below under their own licences. Each keeps its own copyright notice; the licence texts ship inside the packages in `node_modules` and must be kept with any copy of the packages you distribute (for example in the Docker image).

Checked from `package.json` and `package-lock.json` on the date of this file. Re-check after upgrades: `npm ls --all` and the licence field of each package.

## Direct dependencies

| Package | Licence | Use |
| --- | --- | --- |
| react, react-dom | MIT | UI |
| three | MIT | 3D engine |
| @react-three/fiber, @react-three/drei | MIT | 3D in React and helpers |
| @react-three/postprocessing | MIT | Screen effects |
| postprocessing | Zlib | Screen effects |
| n8ao | CC0-1.0 | Ambient occlusion |
| docx | MIT | Word documents |
| exceljs | MIT | Excel documents |
| jspdf | MIT | PDF documents |
| pptxgenjs | MIT | PowerPoint documents |

## Build and test tools (not shipped to users)

vite, @vitejs/plugin-react, eslint, @eslint/js, eslint-plugin-react-hooks, eslint-plugin-react-refresh, globals, @types/react, @types/react-dom: all MIT.

## Transitive production dependencies

Mostly MIT (about 255 packages), plus ISC (16), Apache-2.0 (7), BSD-3-Clause (2), Zlib, CC0-1.0, Unlicense, BlueOak-1.0.0, MPL-2.0 or Apache-2.0 (dual), and a few dual-licensed ones (MIT or GPL-3.0-or-later: we use the MIT option). Two packages have no licence field in their package.json and one points to a "FEEL-FREE" file; review these before distributing: list them with

    node -e "const l=require('./package-lock.json').packages;for(const [k,v] of Object.entries(l)){if(!k||v.dev)continue;try{const q=require('./'+k+'/package.json');if(!q.license||String(q.license).includes('SEE'))console.log(k,q.license)}catch{}}"

## Fonts

| Font | Licence | Where | Note |
| --- | --- | --- | --- |
| Montserrat | SIL Open Font Licence 1.1 | `public/fonts`, `examples/standards/fonts` | Licence text is included (`Montserrat-OFL.txt`). Free to use and embed. |
| Open Sans | SIL Open Font Licence 1.1 | Loaded from Google Fonts by `fontUrl` | Free to use. Remove `fontUrl` for offline installs. |
| Garet | Commercial (not open source) | `public/fonts`, `examples/standards/fonts` | No licence file in the repo. **Confirm a licence covering web and document embedding** before shipping, or replace it with an open font. |

## Items to confirm (not code)

- **Origin of the 3D office base.** The first import was a "3D dashboard" zip. Its licence or ownership is not recorded in the repo. Confirm that it was written by Meridian or that its licence allows resale of derivatives, then record the result here.
- **Client materials** (Standards logo, brand, 2026 training catalogue and PDF, trainer library, `Assets` folder with photographs of named people): owned by Standards or the people shown. Keep them out of the generic template and out of other clients' deployments, and keep written permission for the photographs.
- **Generated documents.** Starter templates in `server/starter-templates` were made with the libraries above and contain no third-party content.
- **AI providers.** Use is governed by the terms of the provider whose key the client supplies (Anthropic by default).
