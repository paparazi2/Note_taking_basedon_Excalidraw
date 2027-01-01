<div align="center">

# ✏️ ExcaliNotes

### Your daily notebook, powered by Excalidraw

**Write with a pen-tab, solve questions, draw diagrams — organised in notebooks and pages, autosaved in your browser.**

![React](https://img.shields.io/badge/React-18-61dafb?style=for-the-badge&logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-8-646cff?style=for-the-badge&logo=vite&logoColor=white)
![Excalidraw](https://img.shields.io/badge/Excalidraw-0.18-6965db?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

</div>

---

## ✨ Features

- 📓 **Notebooks** — create, rename (double-click or ✎) and delete subject-wise notebooks
- 📄 **Pages** — add, rename and delete pages inside a notebook, with a page list in the sidebar
- 🖊️ **Pen-tab friendly** — full Excalidraw canvas: freehand writing with pressure, shapes, arrows, text, images, perfect for solving questions and drawing circuit/block diagrams
- 💾 **Autosave** — every stroke is saved to your browser's local storage within a second; reload or close the tab, your notes are still there
- 📐 **Page templates** — Blank, Lined narrow / normal / wide, Grid small / normal / large, Dotted, Cornell, Two-column and Dark page, with a visual picker, switchable per page
- 🖊️ **Quick pen bar** — floating bar with extra-thin to thick pen sizes, 5 colours, eraser, hand and select tools, so you don't need Excalidraw's big settings panel while writing
- 📱 **Tablet friendly** — hide the sidebar for a full-width page (auto-hidden on narrow screens), fullscreen mode, and a Fit-page button
- 💾 **Backup & restore** — download all notebooks as one JSON file and import it on another device (replace or merge)
- 📕 **Import PDF** — bring in a class PDF (up to 30 pages); each page becomes a notebook page you can write on top of
- 🔍 **Search** — find notebooks and pages by name, or by any text you typed on a page
- 🖼️ **Export page as PNG** — one click, ready to share
- 📕 **Export notebook as PDF** — every page becomes one A4 page in a single PDF
- 🌐 **Works offline after load** — no account, no server, your notes never leave your device

## 🚀 Run it

```bash
npm install
npm run dev      # open the printed localhost URL
```

Production build:

```bash
npm run build    # output in dist/
npm run preview  # serve the production build locally
```

The `dist/` folder is fully static — drop it on GitHub Pages, Netlify, Vercel or any static host. The build uses a relative base path, so it works from a sub-folder too.

## 🧭 How to use

1. Click **＋** next to *Notebooks* to make a notebook (e.g. "Signals & Systems").
2. Click **＋** next to *Pages* to add pages as you write.
3. Pick a **Template** (Lined / Grid / Dotted / Blank) from the top bar.
4. Write with your pen-tab or mouse; type text with the **T** tool so search can find it later.
5. Use **⬇ Page PNG** to share one page, or **⬇ Notebook PDF** for the whole notebook.

> ⚠️ Notes live in your browser's local storage on that device. Clearing site data will delete them — export important notebooks to PDF as a backup.

## 🛠️ Tech

| Piece | What it does |
|---|---|
| [React](https://react.dev) + [Vite](https://vite.dev) | App shell and build |
| [@excalidraw/excalidraw](https://github.com/excalidraw/excalidraw) | The drawing/writing canvas |
| [jsPDF](https://github.com/parallax/jsPDF) | Notebook PDF export |
| localStorage | Autosave of notebooks, pages and scenes |
| [pdf.js](https://mozilla.github.io/pdf.js/) | Rendering imported PDFs to page images |

## 🙏 Credit & license

ExcaliNotes is built on **[Excalidraw](https://github.com/excalidraw/excalidraw)**, the open-source virtual whiteboard, used here as a library under its **MIT license**. All credit for the canvas, drawing tools and hand-drawn look goes to the Excalidraw team and contributors.

This project is released under the **MIT license** — use it, change it, make it your own.
