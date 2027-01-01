import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Excalidraw, exportToBlob, restore } from "@excalidraw/excalidraw";
import { jsPDF } from "jspdf";

const STORE_KEY = "excalinotes-v1";
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/* ---------- page templates (one locked SVG background element) ---------- */
const PAGE_W = 1400;
const PAGE_H = 1980; // ~A4 ratio

const TEMPLATES = [
  { kind: "blank", label: "Blank" },
  { kind: "lined-narrow", label: "Lined narrow" },
  { kind: "lined", label: "Lined" },
  { kind: "lined-wide", label: "Lined wide" },
  { kind: "grid-small", label: "Grid small" },
  { kind: "grid", label: "Grid" },
  { kind: "grid-large", label: "Grid large" },
  { kind: "dotted", label: "Dotted" },
  { kind: "cornell", label: "Cornell" },
  { kind: "two-column", label: "Two column" },
  { kind: "dark", label: "Dark page" },
];

function templateSvg(kind) {
  const dark = kind === "dark";
  const line = dark ? "#3a4356" : "#c9d4e8";
  let body = `<rect width="${PAGE_W}" height="${PAGE_H}" fill="${dark ? "#14181f" : "#ffffff"}"/>`;
  const ruled = (step, x1 = 60, x2 = PAGE_W - 60, margin = true) => {
    for (let y = 120; y < PAGE_H - 40; y += step)
      body += `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${line}" stroke-width="2"/>`;
    if (margin) body += `<line x1="110" y1="0" x2="110" y2="${PAGE_H}" stroke="${dark ? "#5a3a3a" : "#f3b8b8"}" stroke-width="2"/>`;
  };
  const grid = (step) => {
    for (let x = step; x < PAGE_W; x += step)
      body += `<line x1="${x}" y1="0" x2="${x}" y2="${PAGE_H}" stroke="${line}" stroke-width="1"/>`;
    for (let y = step; y < PAGE_H; y += step)
      body += `<line x1="0" y1="${y}" x2="${PAGE_W}" y2="${y}" stroke="${line}" stroke-width="1"/>`;
  };
  if (kind === "lined") ruled(56);
  else if (kind === "lined-narrow") ruled(40);
  else if (kind === "lined-wide") ruled(76);
  else if (kind === "dark") ruled(56);
  else if (kind === "grid") grid(40);
  else if (kind === "grid-small") grid(28);
  else if (kind === "grid-large") grid(68);
  else if (kind === "dotted") {
    for (let x = 60; x < PAGE_W; x += 48)
      for (let y = 60; y < PAGE_H; y += 48)
        body += `<circle cx="${x}" cy="${y}" r="3" fill="#a9bcd8"/>`;
  } else if (kind === "cornell") {
    ruled(56, 430, PAGE_W - 60, false);
    body += `<line x1="400" y1="0" x2="400" y2="${PAGE_H - 320}" stroke="#8fa8cc" stroke-width="3"/>`;
    body += `<line x1="60" y1="${PAGE_H - 320}" x2="${PAGE_W - 60}" y2="${PAGE_H - 320}" stroke="#8fa8cc" stroke-width="3"/>`;
  } else if (kind === "two-column") {
    ruled(56, 60, 660, false);
    ruled(56, 740, PAGE_W - 60, false);
    body += `<line x1="700" y1="40" x2="700" y2="${PAGE_H - 40}" stroke="#8fa8cc" stroke-width="3"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE_W}" height="${PAGE_H}">${body}</svg>`;
}

function templateScene(kind) {
  if (kind === "blank") return { elements: [], files: {} };
  const fileId = "tpl-" + kind;
  const dataURL =
    "data:image/svg+xml;base64," + btoa(unescape(encodeURIComponent(templateSvg(kind))));
  return {
    elements: [
      {
        id: "tpl-bg",
        type: "image",
        x: 0,
        y: 0,
        width: PAGE_W,
        height: PAGE_H,
        angle: 0,
        strokeColor: "transparent",
        backgroundColor: "transparent",
        fillStyle: "solid",
        strokeWidth: 1,
        strokeStyle: "solid",
        roughness: 0,
        opacity: 100,
        groupIds: [],
        frameId: null,
        roundness: null,
        seed: 1,
        version: 1,
        versionNonce: 1,
        isDeleted: false,
        boundElements: null,
        updated: Date.now(),
        link: null,
        locked: true,
        fileId,
        status: "saved",
        scale: [1, 1],
        crop: null,
        customData: null,
        index: "a0",
      },
    ],
    files: {
      [fileId]: { mimeType: "image/svg+xml", id: fileId, dataURL, created: Date.now() },
    },
  };
}

function newPage(title = "Untitled page", template = "lined") {
  const t = templateScene(template);
  return {
    id: uid(),
    title,
    template,
    updated: Date.now(),
    scene: { elements: t.elements, appState: { viewBackgroundColor: "#ffffff" }, files: t.files },
  };
}

function seedData() {
  const nb = { id: uid(), name: "My Notebook", created: Date.now(), pages: [newPage("Page 1")] };
  return { notebooks: [nb], activeNotebook: nb.id, activePage: nb.pages[0].id };
}


/* Only persist a small, safe slice of appState. Saving the whole appState
   stored transient flags like isLoading:true, which made the next load
   stick on "Loading scene..." and render blank. */
const APPSTATE_KEYS = [
  "viewBackgroundColor", "theme", "currentItemFontFamily", "currentItemFontSize",
  "currentItemStrokeColor", "currentItemBackgroundColor", "currentItemFillStyle",
  "currentItemStrokeWidth", "currentItemStrokeStyle", "currentItemRoughness",
  "currentItemOpacity", "scrollX", "scrollY", "zoom", "gridSize",
];
function sanitizeAppState(appState) {
  const out = { viewBackgroundColor: "#ffffff" };
  if (appState) for (const k of APPSTATE_KEYS) if (appState[k] !== undefined) out[k] = appState[k];
  return out;
}
function normalizeScene(scene) {
  return {
    elements: Array.isArray(scene?.elements) ? scene.elements : [],
    appState: sanitizeAppState(scene?.appState),
    files: scene?.files && typeof scene.files === "object" ? scene.files : {},
  };
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const d = JSON.parse(raw);
      if (d.notebooks?.length) {
        // Repair scenes saved by older builds (bad appState, missing fields).
        for (const nb of d.notebooks) for (const pg of nb.pages || []) pg.scene = normalizeScene(pg.scene);
        return d;
      }
    }
  } catch {}
  return seedData();
}

const pageText = (page) =>
  (page.scene?.elements || [])
    .filter((e) => e.type === "text" && !e.isDeleted)
    .map((e) => e.text || "")
    .join(" ")
    .toLowerCase();

export default function App() {
  const [data, setData] = useState(loadData);
  const [query, setQuery] = useState("");
  const [savedAt, setSavedAt] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 900);
  const [tplOpen, setTplOpen] = useState(false);
  const [pen, setPen] = useState({ width: 1, color: "#1e1e1e", tool: "freedraw" });
  const importRef = useRef(null);
  const pdfRef = useRef(null);
  const apiRef = useRef(null);
  const saveTimer = useRef(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  const notebook = data.notebooks.find((n) => n.id === data.activeNotebook) || data.notebooks[0];
  const page = notebook?.pages.find((p) => p.id === data.activePage) || notebook?.pages[0];

  const persist = useCallback(() => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(dataRef.current));
        setSavedAt(new Date());
      } catch (e) {
        console.warn("Autosave failed (storage full?)", e);
      }
    }, 600);
  }, []);

  /* autosave whole store (debounced) */
  useEffect(() => { persist(); }, [data, persist]);

  // Clone from dataRef so canvas edits held only in the ref are not lost.
  const update = (fn) =>
    setData(() => {
      const d = fn(structuredClone(dataRef.current));
      dataRef.current = d;
      return d;
    });

  /* ----- notebooks ----- */
  const addNotebook = () => {
    const name = prompt("Notebook name?", "New Notebook");
    if (!name) return;
    const nb = { id: uid(), name, created: Date.now(), pages: [newPage("Page 1")] };
    update((d) => {
      d.notebooks.push(nb);
      d.activeNotebook = nb.id;
      d.activePage = nb.pages[0].id;
      return d;
    });
  };
  const renameNotebook = (nb) => {
    const name = prompt("Rename notebook", nb.name);
    if (!name) return;
    update((d) => {
      d.notebooks.find((n) => n.id === nb.id).name = name;
      return d;
    });
  };
  const deleteNotebook = (nb) => {
    if (data.notebooks.length === 1) return alert("At least one notebook must stay.");
    if (!confirm(`Delete notebook "${nb.name}" and all its pages?`)) return;
    update((d) => {
      d.notebooks = d.notebooks.filter((n) => n.id !== nb.id);
      if (d.activeNotebook === nb.id) {
        d.activeNotebook = d.notebooks[0].id;
        d.activePage = d.notebooks[0].pages[0]?.id;
      }
      return d;
    });
  };

  /* ----- pages ----- */
  const addPage = () => {
    const p = newPage(`Page ${notebook.pages.length + 1}`, page?.template || "lined");
    update((d) => {
      d.notebooks.find((n) => n.id === notebook.id).pages.push(p);
      d.activePage = p.id;
      return d;
    });
  };
  const renamePage = (p) => {
    const title = prompt("Rename page", p.title);
    if (!title) return;
    update((d) => {
      d.notebooks.find((n) => n.id === notebook.id).pages.find((x) => x.id === p.id).title = title;
      return d;
    });
  };
  const deletePage = (p) => {
    if (notebook.pages.length === 1) return alert("A notebook needs at least one page.");
    if (!confirm(`Delete page "${p.title}"?`)) return;
    update((d) => {
      const nb = d.notebooks.find((n) => n.id === notebook.id);
      nb.pages = nb.pages.filter((x) => x.id !== p.id);
      if (d.activePage === p.id) d.activePage = nb.pages[0].id;
      return d;
    });
  };
  const setTemplate = (kind) => {
    if (!page || kind === page.template) return;
    const api = apiRef.current;
    if (!api) return;
    const els = api.getSceneElements().filter((e) => e.id !== "tpl-bg");
    const t = templateScene(kind);
    api.updateScene({ elements: [...t.elements, ...els] });
    if (Object.keys(t.files).length) api.addFiles(Object.values(t.files));
    update((d) => {
      d.notebooks.find((n) => n.id === notebook.id).pages.find((x) => x.id === page.id).template = kind;
      return d;
    });
  };

  /* ----- canvas change -> ref + debounced persist only -----
     Excalidraw fires onChange on mount and on every pointer move.
     Calling setData here re-rendered the whole app (incl. Excalidraw with a
     fresh initialData object) on every change -> render loop -> blank page.
     So: write into the ref, persist debounced, never setState. */
  const onCanvasChange = useCallback((elements, appState, files) => {
    const d = dataRef.current;
    const nb = d.notebooks.find((n) => n.id === d.activeNotebook);
    const p = nb?.pages.find((x) => x.id === d.activePage);
    if (!p) return;
    p.scene = { elements, appState: sanitizeAppState(appState), files };
    p.updated = Date.now();
    persist();
  }, [persist]);

  const setApi = useCallback((api) => { apiRef.current = api; }, []);


  /* ----- quick pen bar ----- */
  const applyPen = (next) => {
    const p = { ...pen, ...next };
    setPen(p);
    const api = apiRef.current;
    if (!api) return;
    api.updateScene({
      appState: { currentItemStrokeWidth: p.width, currentItemStrokeColor: p.color },
    });
    api.setActiveTool({ type: p.tool });
  };

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const fitPage = () => {
    const api = apiRef.current;
    if (!api) return;
    const els = api.getSceneElements();
    const bg = els.find((e) => e.id === "tpl-bg" || e.id.startsWith("pdf-bg"));
    api.scrollToContent(bg ? [bg] : els, { fitToViewport: true, viewportZoomFactor: 0.95, animate: true });
  };

  /* ----- backup export / import ----- */
  const exportBackup = () => {
    const blob = new Blob([JSON.stringify(dataRef.current, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `excalinotes-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importBackup = async (file) => {
    try {
      const d = JSON.parse(await file.text());
      if (!Array.isArray(d.notebooks) || !d.notebooks.length) throw new Error("bad file");
      for (const nb of d.notebooks) for (const pg of nb.pages || []) pg.scene = normalizeScene(pg.scene);
      const replace = confirm("Replace ALL current notes with this backup?\nOK = replace, Cancel = merge (add as extra notebooks)");
      update((cur) => {
        if (replace) return { notebooks: d.notebooks, activeNotebook: d.notebooks[0].id, activePage: d.notebooks[0].pages[0]?.id };
        const ids = new Set(cur.notebooks.map((n) => n.id));
        for (const nb of d.notebooks) { if (ids.has(nb.id)) nb.id = uid(); cur.notebooks.push(nb); }
        return cur;
      });
      alert("Backup imported.");
    } catch { alert("That file is not a valid ExcaliNotes backup."); }
  };

  /* ----- PDF import: render pages to images, annotate on top ----- */
  const importPdf = async (file) => {
    try {
      const pdfjs = await import("pdfjs-dist");
      const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
      const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
      const count = Math.min(doc.numPages, 30);
      if (doc.numPages > 30) alert(`PDF has ${doc.numPages} pages; importing first 30.`);
      const pages = [];
      for (let i = 1; i <= count; i++) {
        const pg = await doc.getPage(i);
        const vp = pg.getViewport({ scale: 1 });
        const scale = PAGE_W / vp.width;
        const viewport = pg.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = viewport.width; canvas.height = viewport.height;
        await pg.render({ canvasContext: canvas.getContext("2d"), viewport }).promise;
        const dataURL = canvas.toDataURL("image/jpeg", 0.85);
        const fileId = "pdf-" + uid();
        const h = Math.round(viewport.height);
        pages.push({
          id: uid(), title: `${file.name.replace(/\.pdf$/i, "")} p${i}`, template: "blank", updated: Date.now(),
          scene: {
            elements: [{
              id: "pdf-bg-" + i, type: "image", x: 0, y: 0, width: PAGE_W, height: h,
              angle: 0, strokeColor: "transparent", backgroundColor: "transparent", fillStyle: "solid",
              strokeWidth: 1, strokeStyle: "solid", roughness: 0, opacity: 100, groupIds: [], frameId: null,
              roundness: null, seed: 1, version: 1, versionNonce: 1, isDeleted: false, boundElements: null,
              updated: Date.now(), link: null, locked: true, fileId, status: "saved", scale: [1, 1],
              crop: null, customData: null, index: "a0",
            }],
            appState: { viewBackgroundColor: "#ffffff" },
            files: { [fileId]: { mimeType: "image/jpeg", id: fileId, dataURL, created: Date.now() } },
          },
        });
      }
      update((d) => {
        const nb = d.notebooks.find((n) => n.id === notebook.id);
        nb.pages.push(...pages);
        d.activePage = pages[0].id;
        return d;
      });
      alert(`Imported ${count} PDF page(s) into "${notebook.name}". Write on top with the pen.`);
    } catch (e) {
      console.warn("PDF import failed", e);
      alert("Could not import that PDF.");
    }
  };

  /* ----- export ----- */
  const sceneToPngBlob = (scene) =>
    exportToBlob({
      elements: scene.elements,
      appState: { ...scene.appState, exportBackground: true },
      files: scene.files,
      mimeType: "image/png",
    });

  const latestNotebook = () =>
    dataRef.current.notebooks.find((n) => n.id === notebook.id) || notebook;

  const exportPng = async () => {
    const pg = latestNotebook().pages.find((x) => x.id === page.id) || page;
    const blob = await sceneToPngBlob(normalizeScene(pg.scene));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${notebook.name} - ${page.title}.png`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const exportPdf = async () => {
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const pages = latestNotebook().pages;
    for (let i = 0; i < pages.length; i++) {
      const blob = await sceneToPngBlob(normalizeScene(pages[i].scene));
      const url = await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.readAsDataURL(blob);
      });
      if (i > 0) pdf.addPage();
      pdf.addImage(url, "PNG", 10, 10, 190, 277, undefined, "FAST");
    }
    pdf.save(`${notebook.name}.pdf`);
  };

  /* ----- search ----- */
  const q = query.trim().toLowerCase();
  const visibleNotebooks = useMemo(() => {
    if (!q) return data.notebooks;
    return data.notebooks.filter(
      (nb) =>
        nb.name.toLowerCase().includes(q) ||
        nb.pages.some((p) => p.title.toLowerCase().includes(q) || pageText(p).includes(q))
    );
  }, [data, q]);

  const initialData = useMemo(() => {
    if (!page) return null;
    const scene = normalizeScene(
      dataRef.current.notebooks
        .find((n) => n.id === notebook?.id)
        ?.pages.find((x) => x.id === page.id)?.scene || page.scene
    );
    try {
      // restore() validates/normalizes elements (incl. the template image),
      // appState and files for this Excalidraw version.
      const restored = restore(scene, null, null, { refreshDimensions: false });
      return { ...restored, scrollToContent: true };
    } catch (e) {
      console.warn("Scene restore failed, using raw scene", e);
      return { ...scene, appState: { ...scene.appState, collaborators: new Map() }, scrollToContent: true };
    }
    // Recompute only when switching page, never on canvas edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page?.id]);

  if (!notebook || !page) return <div className="empty">Loading…</div>;

  return (
    <div className="layout">
      <aside className={"sidebar" + (sidebarOpen ? "" : " hidden")}>
        <div className="brand">✏️ ExcaliNotes <button className="icon-btn" onClick={() => setSidebarOpen(false)} title="Hide sidebar">⟨</button></div>
        <input
          className="search"
          placeholder="Search notebooks, pages, typed text…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />

        <div className="side-head">
          <span>Notebooks</span>
          <button onClick={addNotebook} title="New notebook">＋</button>
        </div>
        <ul className="list">
          {visibleNotebooks.map((nb) => (
            <li key={nb.id} className={nb.id === notebook.id ? "active" : ""}>
              <span
                className="grow"
                onClick={() =>
                  update((d) => {
                    d.activeNotebook = nb.id;
                    d.activePage = nb.pages[0]?.id;
                    return d;
                  })
                }
                onDoubleClick={() => renameNotebook(nb)}
              >
                📓 {nb.name}
                <small>{nb.pages.length} pages</small>
              </span>
              <button onClick={() => renameNotebook(nb)} title="Rename">✎</button>
              <button onClick={() => deleteNotebook(nb)} title="Delete">🗑</button>
            </li>
          ))}
          {visibleNotebooks.length === 0 && <li className="muted">No match</li>}
        </ul>

        <div className="side-head">
          <span>Pages — {notebook.name}</span>
          <button onClick={addPage} title="New page">＋</button>
        </div>
        <ul className="list pages">
          {notebook.pages
            .filter(
              (p) => !q || p.title.toLowerCase().includes(q) || pageText(p).includes(q) || notebook.name.toLowerCase().includes(q)
            )
            .map((p) => (
              <li key={p.id} className={p.id === page.id ? "active" : ""}>
                <span
                  className="grow"
                  onClick={() => update((d) => ((d.activePage = p.id), d))}
                  onDoubleClick={() => renamePage(p)}
                >
                  📄 {p.title}
                  <small>{new Date(p.updated).toLocaleDateString()}</small>
                </span>
                <button onClick={() => renamePage(p)} title="Rename">✎</button>
                <button onClick={() => deletePage(p)} title="Delete">🗑</button>
              </li>
            ))}
        </ul>

        <div className="side-actions">
          <button onClick={exportBackup}>⬇ Backup</button>
          <button onClick={() => importRef.current?.click()}>⬆ Restore</button>
          <button onClick={() => pdfRef.current?.click()}>📕 Import PDF</button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden
            onChange={(e) => { if (e.target.files[0]) importBackup(e.target.files[0]); e.target.value = ""; }} />
          <input ref={pdfRef} type="file" accept="application/pdf,.pdf" hidden
            onChange={(e) => { if (e.target.files[0]) importPdf(e.target.files[0]); e.target.value = ""; }} />
        </div>
        <div className="side-foot">
          {savedAt ? `Autosaved ${savedAt.toLocaleTimeString()}` : "Autosave on"}
        </div>
      </aside>

      <main className="main">
        <div className="toolbar">
          {!sidebarOpen && (
            <button onClick={() => setSidebarOpen(true)} title="Show notebooks">☰</button>
          )}
          <strong>
            {notebook.name} / {page.title}
          </strong>
          <div className="tpl-wrap">
            <button onClick={() => setTplOpen((o) => !o)}>
              📐 {TEMPLATES.find((t) => t.kind === page.template)?.label || page.template} ▾
            </button>
            {tplOpen && (
              <div className="tpl-menu">
                {TEMPLATES.map((t) => (
                  <button key={t.kind} className={t.kind === page.template ? "active" : ""}
                    onClick={() => { setTemplate(t.kind); setTplOpen(false); }}>
                    <span className={"tpl-thumb tpl-" + t.kind} />
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <span className="spacer" />
          <button onClick={fitPage} title="Fit whole page on screen">⛶ Fit page</button>
          <button onClick={toggleFullscreen} title="Fullscreen">🖥 Fullscreen</button>
          <button onClick={exportPng}>⬇ Page PNG</button>
          <button onClick={exportPdf}>⬇ Notebook PDF</button>
        </div>
        <div className="canvas">
          <Excalidraw
            key={page.id}
            excalidrawAPI={setApi}
            initialData={initialData}
            onChange={onCanvasChange}
          />
          <div className="penbar">
            {[0.5, 1, 2, 4].map((w) => (
              <button key={w} title={`Pen ${w === 0.5 ? "extra thin" : w}`}
                className={pen.tool === "freedraw" && pen.width === w ? "active" : ""}
                onClick={() => applyPen({ width: w, tool: "freedraw" })}>
                <span className="pen-dot" style={{ width: 4 + w * 3, height: 4 + w * 3 }} />
              </button>
            ))}
            <span className="pen-sep" />
            {["#1e1e1e", "#1971c2", "#e03131", "#2f9e44", "#f08c00"].map((c) => (
              <button key={c} title={c}
                className={pen.tool === "freedraw" && pen.color === c ? "active" : ""}
                onClick={() => applyPen({ color: c, tool: "freedraw" })}>
                <span className="color-dot" style={{ background: c }} />
              </button>
            ))}
            <span className="pen-sep" />
            <button title="Eraser" className={pen.tool === "eraser" ? "active" : ""}
              onClick={() => applyPen({ tool: "eraser" })}>🧽</button>
            <button title="Hand (move page)" className={pen.tool === "hand" ? "active" : ""}
              onClick={() => applyPen({ tool: "hand" })}>✋</button>
            <button title="Select" className={pen.tool === "selection" ? "active" : ""}
              onClick={() => applyPen({ tool: "selection" })}>↖</button>
          </div>
        </div>
      </main>
    </div>
  );
}
