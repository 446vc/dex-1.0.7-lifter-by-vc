import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Braces, Check, ChevronDown, CircleAlert, CircleHelp, Code2, Copy, CornerDownLeft, Download, FileCheck2, FileCode2, Gamepad2, Github, House, Layers3, LayoutGrid, LoaderCircle, LockKeyhole, Maximize2, Minimize2, Play, RotateCcw, Search, Upload, X } from 'lucide-react';
import CodeEditor from './CodeEditor.jsx';
import { deobfuscate } from './lib/deobfuscate.js';

const samples = [
  { id: 'small', name: 'Hello world', description: 'One line', detail: 'A simple print statement. A good place to start.', category: 'Basics', icon: Braces, file: 'small.obfuscated.lua' },
  { id: 'medium', name: 'Medium script', description: 'Functions and tables', detail: 'Players, tables, sorting and loops.', category: 'Scripts', icon: FileCode2, file: 'medium.obfuscated.lua' },
  { id: 'gui', name: 'GUI example', description: 'Roblox interface', detail: 'A GUI with a click handler and a spawned task.', category: 'Roblox', icon: Gamepad2, file: 'gui.obfuscated.lua' },
];

const categories = [
  { name: 'All', icon: LayoutGrid },
  { name: 'Basics', icon: Braces },
  { name: 'Scripts', icon: FileCode2 },
  { name: 'Roblox', icon: Gamepad2 },
];

function formatInput(source) {
  const out = [];
  let quote = null, escaped = false, comment = false, lineComment = false;
  for (let i = 0; i < source.length; i++) {
    const c = source[i], next = source[i + 1];
    if (lineComment) { out.push(c); if (c === '\n') lineComment = false; continue; }
    if (quote) { out.push(c); if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === quote) quote = null; continue; }
    if (c === '-' && next === '-') { out.push(c, next); i++; lineComment = true; continue; }
    if (c === '"' || c === "'") { quote = c; out.push(c); continue; }
    if (c === ';') { out.push(c, '\n'); continue; }
    if (c === ',' && next === '[') { out.push(c, '\n  '); continue; }
    if (source.startsWith('local ', i) && (i === 0 || /[\s;)]/.test(source[i - 1]))) { if (out.length && out.at(-1) !== '\n') out.push('\n  '); out.push('local '); i += 5; continue; }
    out.push(c);
  }
  return out.join('').replace(/\n{3,}/g, '\n\n');
}

function Logo({ className = '', alt = '' }) {
  return <img className={`logo-mark ${className}`} src="/icon.jpg?v=2" alt={alt} width="112" height="112" aria-hidden={alt ? undefined : 'true'}/>;
}

const PURPLE = '#b30fe6';
const INK = '#140a18';
const PAINT = '#ffffff';

function splat(context, random, x, y, radius, color, { spikes = 10, spikeLength = [40, 180], drops = 16, dropRange = [20, 260], drips = 0, stretch = 1, lobe = radius * .2 } = {}) {
  const rotation = random() * Math.PI * 2;
  context.fillStyle = color;
  context.save();
  context.translate(x, y); context.rotate(rotation); context.scale(stretch, 1 / Math.sqrt(stretch));
  const points = 26 + Math.floor(random() * 14);
  const edge = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2 + (random() - .5) * .12;
    const distance = radius - lobe * .2 + random() * lobe;
    edge.push([Math.cos(angle) * distance, Math.sin(angle) * distance]);
  }
  context.beginPath();
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let start = mid(edge[points - 1], edge[0]);
  context.moveTo(start[0], start[1]);
  for (let i = 0; i < points; i++) { const next = mid(edge[i], edge[(i + 1) % points]); context.quadraticCurveTo(edge[i][0], edge[i][1], next[0], next[1]); }
  context.fill();
  for (let i = 0; i < spikes; i++) {
    const angle = random() * Math.PI * 2;
    const width = .035 + random() * .07;
    const length = radius + spikeLength[0] + random() * (spikeLength[1] - spikeLength[0]);
    const base = radius - Math.min(radius * .2, 40);
    context.beginPath();
    context.moveTo(Math.cos(angle - width * 2) * base, Math.sin(angle - width * 2) * base);
    context.quadraticCurveTo(Math.cos(angle - width * .35) * (base + length) / 2, Math.sin(angle - width * .35) * (base + length) / 2, Math.cos(angle) * length, Math.sin(angle) * length);
    context.quadraticCurveTo(Math.cos(angle + width * .35) * (base + length) / 2, Math.sin(angle + width * .35) * (base + length) / 2, Math.cos(angle + width * 2) * base, Math.sin(angle + width * 2) * base);
    context.fill();
    const tip = 2 + random() * Math.min(14, radius * .08);
    context.beginPath(); context.arc(Math.cos(angle) * length, Math.sin(angle) * length, tip, 0, Math.PI * 2); context.fill();
    if (random() > .35) {
      const far = length + 8 + random() * 40;
      context.beginPath(); context.arc(Math.cos(angle) * far, Math.sin(angle) * far, tip * (.35 + random() * .5), 0, Math.PI * 2); context.fill();
    }
  }
  for (let i = 0; i < drops; i++) {
    const angle = random() * Math.PI * 2;
    const reach = random();
    const distance = radius + lobe + dropRange[0] + reach * (dropRange[1] - dropRange[0]);
    const size = (1 - reach * .75) * (1.5 + random() * 9);
    context.beginPath();
    context.ellipse(Math.cos(angle) * distance, Math.sin(angle) * distance, size * (1 + random() * 1.8), size, angle, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
  for (let i = 0; i < drips; i++) {
    const offset = (random() - .5) * radius * 1.3;
    const top = y + Math.sqrt(Math.max(0, radius * radius - offset * offset)) * .78;
    const length = 30 + random() * radius * .9;
    const width = 4 + random() * Math.min(16, radius * .09);
    context.beginPath();
    context.moveTo(x + offset - width / 2, top - 10);
    context.lineTo(x + offset - width / 2, top + length);
    context.arc(x + offset, top + length, width / 2, Math.PI, 0, true);
    context.lineTo(x + offset + width / 2, top - 10);
    context.fill();
    context.beginPath(); context.arc(x + offset, top + length + width * .2, width * .72, 0, Math.PI * 2); context.fill();
  }
}

function PaintSplash() {
  const canvas = useRef(null);

  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const context = element.getContext('2d');
    if (!context) return;
    let seed = 1077;
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    let lastWidth = 0;
    function draw(force) {
      const width = window.innerWidth, height = window.innerHeight;
      if (width < 200 || height < 200) return;
      if (!force && width === lastWidth && Math.abs(height - element.clientHeight) < 2) return;
      lastWidth = width;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      element.width = width * scale; element.height = height * scale;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      seed = 1077;
      const mobile = width < 760;
      const half = mobile ? width / 2 - 26 : Math.min(width / 2 - 80, 575);
      const margin = width / 2 - half;

      context.fillStyle = PURPLE; context.fillRect(0, 0, width, height);

      for (let i = 0; i < (mobile ? 3 : 7); i++) {
        const left = random() > .5;
        const x = left ? random() * margin * 1.1 : width - random() * margin * 1.1;
        splat(context, random, x, random() * height, 12 + random() * (mobile ? 18 : 46), INK, { spikes: 7, spikeLength: [10, 70], drops: 12, dropRange: [8, 120], drips: 1 });
      }

      const core = half / .94;
      const rows = Math.ceil(height / (core * .7)) + 2;
      const step = height / (rows - 2);
      for (let i = 0; i < rows; i++) {
        splat(context, random, width / 2, -step / 2 + i * step, core, PAINT, { lobe: mobile ? 14 : 46, spikes: mobile ? 11 : 16, spikeLength: [mobile ? 6 : 24, mobile ? 30 : 150], drops: mobile ? 10 : 30, dropRange: [6, mobile ? 30 : 170], drips: 0 });
      }

      for (let i = 0; i < (mobile ? 4 : 14); i++) {
        const left = random() > .5;
        const x = left ? random() * margin * .85 : width - random() * margin * .85;
        const size = mobile ? 5 + random() * 9 : 8 + random() * 34;
        splat(context, random, x, random() * height, size, PAINT, { lobe: size * .35, spikes: 8, spikeLength: [6, mobile ? 26 : 90], drops: 16, dropRange: [6, mobile ? 30 : 120], drips: mobile ? 0 : 1, stretch: 1 + random() * 1.6 });
      }

      context.fillStyle = INK;
      for (let i = 0; i < (mobile ? 40 : 160); i++) {
        const left = random() > .5;
        const x = left ? random() * margin * 1.15 : width - random() * margin * 1.15;
        const size = random() * random() * 3.2 + .5;
        context.beginPath(); context.arc(x, random() * height, size, 0, Math.PI * 2); context.fill();
      }
    }
    const redraw = () => draw(false);
    draw(true); window.addEventListener('resize', redraw);
    return () => window.removeEventListener('resize', redraw);
  }, []);

  return <canvas ref={canvas} className="paint-field" aria-hidden="true"/>;
}

function pageFromLocation() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/deobfuscator' || path === '/workspace') return 'workspace';
  if (path === '/samples') return 'samples';
  return 'home';
}

function SamplesPage({ onOpen }) {
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const filtered = samples.filter(item => (category === 'All' || item.category === category) && `${item.name} ${item.description} ${item.detail}`.toLowerCase().includes(search.toLowerCase().trim()));

  useEffect(() => { if (searchOpen) searchRef.current?.focus(); }, [searchOpen]);

  return <section className="samples-page" aria-labelledby="samples-title">
    <div className="page-heading"><h1 id="samples-title">Samples</h1><p>Try a script, then open it in the deobfuscator.</p></div>
    <div className="sample-controls">
      <div className="category-tabs" aria-label="Sample categories">
        {categories.map(({ name, icon: Icon }) => <button key={name} className={category === name ? 'category-tab active' : 'category-tab'} aria-pressed={category === name} onClick={() => setCategory(name)}><Icon size={15} aria-hidden="true"/><span>{name}</span><small>{name === 'All' ? samples.length : samples.filter(item => item.category === name).length}</small></button>)}
      </div>
      <div className={searchOpen ? 'sample-search open' : 'sample-search'}>
        {searchOpen ? <><Search size={17} aria-hidden="true"/><input ref={searchRef} aria-label="Search samples" placeholder="Search samples" value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setSearch(''); setSearchOpen(false); } }}/><button aria-label="Close search" title="Close search" onClick={() => { setSearch(''); setSearchOpen(false); }}><X size={16} aria-hidden="true"/></button></> : <button className="search-toggle" aria-label="Search samples" title="Search samples" onClick={() => setSearchOpen(true)}><Search size={18} aria-hidden="true"/></button>}
      </div>
    </div>
    <p className="sample-count">Showing <strong>{filtered.length}</strong> {filtered.length === 1 ? 'sample' : 'samples'}{category !== 'All' && <> in <strong>{category}</strong></>}</p>
    {filtered.length ? <div className="sample-grid">{filtered.map(item => { const Icon = item.icon; return <button key={item.id} className="sample-card" onClick={() => onOpen(item)} aria-label={`Open ${item.name} sample`}><div className="sample-card-top"><span className="sample-card-icon"><Icon size={22} aria-hidden="true"/></span><ArrowRight size={19} aria-hidden="true"/></div><h2>{item.name}</h2><p>{item.detail}</p><div className="sample-card-footer"><span>{item.category}</span><small>{item.description}</small></div></button>; })}</div> : <div className="sample-empty"><Search size={24} aria-hidden="true"/><p>No samples found.</p><button className="button button-upload" onClick={() => { setCategory('All'); setSearch(''); }}>Clear filters</button></div>}
  </section>;
}

export default function App() {
  const [page, setPage] = useState(pageFromLocation);
  const [input, setInput] = useState('');
  const [output, setOutput] = useState('');
  const [sample, setSample] = useState(null);
  const [filename, setFilename] = useState('');
  const [status, setStatus] = useState('ready');
  const [message, setMessage] = useState('Ready when you are.');
  const [stats, setStats] = useState(null);
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(null);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [options, setOptions] = useState({ guards: true, formatting: true });
  const [error, setError] = useState('');
  const fileInput = useRef(null);
  const timer = useRef(null);
  const operation = useRef(0);
  const modalRef = useRef(null);
  const previousFocus = useRef(null);

  function navigate(path) {
    if (window.location.pathname !== path) window.history.pushState({}, '', path);
    setPage(pageFromLocation()); setMenu(false); setModal(null); window.scrollTo(0, 0);
  }

  function follow(event, path) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(path);
  }

  function openSample(item) {
    navigate('/deobfuscator');
    loadSample(item);
  }

  function closeModal() {
    setModal(null);
    if (modal) previousFocus.current?.focus();
  }

  function openModal(name, event) {
    previousFocus.current = event.currentTarget;
    setMenu(false);
    setModal(name);
  }

  async function loadSample(item) {
    const current = ++operation.current;
    setMenu(false); setSample(item); setFilename(item.file); setStatus('loading'); setMessage('Loading sample…'); setError(''); setCopied(false); setOutput(''); setStats(null);
    try {
      const response = await fetch(`/samples/${item.id}.obfuscated.lua`);
      if (!response.ok) throw new Error('Sample unavailable');
      const obfuscated = await response.text();
      const result = deobfuscate(obfuscated, options);
      if (current !== operation.current) return;
      setInput(formatInput(obfuscated)); setOutput(result.code); setStats(result.stats);
      setStatus('ready'); setMessage('Sample ready.');
    } catch {
      if (current !== operation.current) return;
      setStatus('error'); setError('Couldn’t load that sample. Try again.');
    }
  }

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    function pop() { setPage(pageFromLocation()); setMenu(false); setModal(null); }
    window.addEventListener('popstate', pop);
    return () => window.removeEventListener('popstate', pop);
  }, []);
  useEffect(() => {
    if (!modal) return;
    const dialog = modalRef.current;
    dialog?.querySelector('button')?.focus();
    function trap(event) {
      if (event.key !== 'Tab' || !dialog) return;
      const elements = [...dialog.querySelectorAll('button:not([disabled]), a[href]')];
      if (!elements.length) return;
      if (event.shiftKey && document.activeElement === elements[0]) { event.preventDefault(); elements.at(-1).focus(); }
      else if (!event.shiftKey && document.activeElement === elements.at(-1)) { event.preventDefault(); elements[0].focus(); }
    }
    dialog?.addEventListener('keydown', trap);
    return () => dialog?.removeEventListener('keydown', trap);
  }, [modal]);
  useEffect(() => {
    function keyboard(event) {
      if (event.key === 'Escape') { setMenu(false); if (modal) closeModal(); setExpanded(null); }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && page === 'workspace' && !modal) { event.preventDefault(); run(); }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [input, options, status, modal, page]);

  async function run() {
    if (status === 'working' || status === 'loading') return;
    if (!input.trim()) { setStatus('error'); setError('Paste a script or open a file first.'); return; }
    const current = ++operation.current;
    setStatus('working'); setMessage('Deobfuscating…'); setError('');
    await new Promise(resolve => setTimeout(resolve, 80));
    if (current !== operation.current) return;
    try {
      const result = deobfuscate(input, options);
      setOutput(result.code); setStats(result.stats); setStatus('done'); setMessage('Done.'); setCopied(false);
    } catch (error) {
      setStatus('error'); setError(/payload marker|could not locate the payload/i.test(error.message) ? 'This doesn’t look like a Dexfuscator 1.0.7 script.' : error.message); setMessage('Could not deobfuscate.');
    }
  }

  async function copy() {
    if (!output) return;
    try { await navigator.clipboard.writeText(output); setCopied(true); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 1800); }
    catch { setError('Couldn’t copy automatically. Select the code and copy it manually.'); }
  }

  function download() {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output], { type: 'text/plain' }));
    const link = document.createElement('a'); link.href = url; link.download = cleanFilename; link.click(); URL.revokeObjectURL(url);
  }

  async function upload(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('That file is too large. Choose one under 5 MB.'); return; }
    const current = ++operation.current;
    try {
      const contents = await file.text();
      if (current !== operation.current) return;
      setInput(contents); setFilename(file.name); setOutput(''); setStats(null); setStatus('ready'); setMessage('File opened.'); setError(''); setSample(null); setCopied(false);
    } catch { if (current === operation.current) setError('Couldn’t open that file. Try another one.'); }
  }

  function clearInput() {
    ++operation.current;
    setInput(''); setOutput(''); setStats(null); setFilename(''); setSample(null); setStatus('ready'); setMessage('Ready when you are.'); setError(''); setCopied(false);
  }

  function resetInput() {
    if (sample) loadSample(sample);
    else clearInput();
  }

  function editInput(value) {
    if (!value.trim()) { clearInput(); return; }
    if (status === 'working' || status === 'loading') ++operation.current;
    setInput(value); setError(''); setCopied(false);
    if (output) { setOutput(''); setStats(null); }
    if (status !== 'ready') { setStatus('ready'); setMessage('Ready when you are.'); }
  }

  function dragOver(event) {
    if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setDragging(true); }
  }

  function dragLeave(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
  }

  function dropFile(event) {
    event.preventDefault(); setDragging(false); upload(event.dataTransfer.files?.[0]);
  }

  const size = bytes => bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
  const lineCount = value => value.trim() ? value.trimEnd().split('\n').length : 0;
  const cleanFilename = filename ? filename.replace(/\.obfuscated(?=\.|$)/i, '').replace(/\.(lua|luau|txt)$/i, '') + '.clean.lua' : 'clean.lua';
  return <div className="app-shell">
    <PaintSplash/>
    <header className="site-header">
      <nav className="header-inner" aria-label="Main navigation">
        <a className="logo-link" href="/" onClick={event => follow(event, '/')} aria-label="tungvctung home"><Logo/></a>
        <span className="nav-divider"/>
        <div className="header-actions">
          <a className={page === 'home' ? 'header-action nav-home active' : 'header-action nav-home'} href="/" onClick={event => follow(event, '/')} aria-current={page === 'home' ? 'page' : undefined} aria-label="Home"><House aria-hidden="true"/><span>Home</span></a>
          <a className={page === 'workspace' ? 'header-action nav-tool active' : 'header-action nav-tool'} href="/deobfuscator" onClick={event => follow(event, '/deobfuscator')} aria-current={page === 'workspace' ? 'page' : undefined} aria-label="Deobfuscator"><Code2 aria-hidden="true"/><span className="nav-long">Deobfuscator</span><span className="nav-short">Tool</span></a>
          <a className={page === 'samples' ? 'header-action nav-samples active' : 'header-action nav-samples'} href="/samples" onClick={event => follow(event, '/samples')} aria-current={page === 'samples' ? 'page' : undefined} aria-label="Samples"><Layers3 aria-hidden="true"/><span>Samples</span></a>
        </div>
        <div className="nav-right">
          <button className={modal === 'how' ? 'header-action nav-icon active' : 'header-action nav-icon'} title="How it works" aria-label="How it works" onClick={event => openModal('how', event)}><CircleHelp aria-hidden="true"/></button>
          <a className="header-action nav-icon" href="https://github.com/446vc/dex-1.0.7-lifter-by-vc" target="_blank" rel="noreferrer" title="GitHub" aria-label="GitHub"><Github aria-hidden="true"/></a>
        </div>
      </nav>
    </header>

    <main className={page === 'home' ? 'landing-main' : 'content-main'}>
      {page === 'home' && <section className="landing" aria-labelledby="home-title"><div className="landing-content"><Logo className="hero-logo" alt="tungvctung logo"/><h1 id="home-title">tungvctung</h1><p>tung tung deobf for Lua and Luau.</p><div className="landing-actions"><a className="landing-button primary" href="/deobfuscator" onClick={event => follow(event, '/deobfuscator')}><Code2 size={18} aria-hidden="true"/>Open deobfuscator</a><a className="landing-button secondary" href="/samples" onClick={event => follow(event, '/samples')}><Layers3 size={18} aria-hidden="true"/>View samples</a></div></div></section>}

      {page === 'samples' && <SamplesPage onOpen={openSample}/>}

      {page === 'workspace' && <>
      <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title">tung tung deobf</h1>
        <p>Paste your script or open a file.</p>
      </section>

      <section className="workspace" aria-label="Deobfuscation workspace">
        <div className="workspace-toolbar">
          <div className="workspace-title"><Code2 size={19} aria-hidden="true"/><span>Workspace</span><span className="toolbar-separator"/><span className="workspace-subtitle">Dexfuscator 1.0.7</span></div>
          <div className="workspace-actions">
            <div className="sample-control">
              <button className="button button-subtle" onClick={() => setMenu(!menu)} aria-expanded={menu} aria-controls="sample-menu"><Layers3 size={16} aria-hidden="true"/><span>Load sample</span><ChevronDown size={15} aria-hidden="true" className={menu ? 'chevron open' : 'chevron'}/></button>
              {menu && <>
                <button className="menu-backdrop" aria-label="Close sample menu" tabIndex={-1} onClick={() => setMenu(false)}/>
                <div className="sample-menu" id="sample-menu">
                  <div className="menu-heading">Try a sample</div>
                  {samples.map(item => <button key={item.id} onClick={() => loadSample(item)}><FileCode2 size={18} aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.description}</small></span>{sample?.id === item.id && <Check size={16} aria-hidden="true"/>}</button>)}
                </div>
              </>}
            </div>
            <button className="button button-upload" onClick={() => fileInput.current?.click()}><Upload size={16} aria-hidden="true"/> Open file</button>
            <input ref={fileInput} type="file" accept=".lua,.luau,.txt" hidden onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }}/>
          </div>
        </div>

        <div className={`editor-grid ${expanded ? `expanded-${expanded}` : ''}`}>
          <div className={`editor-pane input-pane${dragging ? ' dragging' : ''}`} onDragOver={dragOver} onDragLeave={dragLeave} onDrop={dropFile}>
            <div className="pane-header">
              <div className="pane-heading"><FileCode2 size={18} aria-hidden="true"/><div><span className="pane-label">Input</span><span className="pane-file" title={filename || 'Lua / Luau'}>{filename || 'Lua / Luau'}</span></div></div>
              <div className="pane-tools">
                <button title="Reset input" aria-label="Reset input" onClick={resetInput}><RotateCcw size={17} aria-hidden="true"/></button>
                <button title={expanded === 'input' ? 'Restore editor' : 'Expand input'} aria-label="Expand input" aria-pressed={expanded === 'input'} onClick={() => setExpanded(expanded === 'input' ? null : 'input')}>{expanded === 'input' ? <Minimize2 size={17} aria-hidden="true"/> : <Maximize2 size={17} aria-hidden="true"/>}</button>
              </div>
            </div>
            <CodeEditor value={input} onChange={editInput} label="Obfuscated Lua input" placeholderText="Paste your Lua or Luau code here…"/>
            {dragging && <div className="drop-overlay"><Upload size={26} aria-hidden="true"/><span>Drop your file here.</span></div>}
            <div className="pane-footer"><span><i className="file-dot"/> Lua</span><span><span>{lineCount(input)} {lineCount(input) === 1 ? 'line' : 'lines'}</span><span className="footer-divider">·</span><span>{input ? size(new Blob([input]).size) : '0 B'}</span><span className="encoding"><span className="footer-divider">·</span> UTF-8</span></span></div>
          </div>
          <div className={`editor-pane output-pane${output ? '' : ' is-empty'}`}>
            <div className="pane-header">
              <div className="pane-heading"><FileCheck2 size={18} aria-hidden="true"/><div><span className="pane-label">Output</span><span className="pane-file" title={output ? cleanFilename : 'Readable Lua'}>{output ? cleanFilename : 'Readable Lua'}</span></div></div>
              <div className="pane-tools">
                <button title={copied ? 'Copied!' : 'Copy output'} aria-label="Copy output" onClick={copy} disabled={!output}>{copied ? <Check size={17} aria-hidden="true"/> : <Copy size={17} aria-hidden="true"/>}</button>
                <button title="Download output" aria-label="Download output" onClick={download} disabled={!output}><Download size={17} aria-hidden="true"/></button>
                <button title={expanded === 'output' ? 'Restore editor' : 'Expand output'} aria-label="Expand output" aria-pressed={expanded === 'output'} onClick={() => setExpanded(expanded === 'output' ? null : 'output')}>{expanded === 'output' ? <Minimize2 size={17} aria-hidden="true"/> : <Maximize2 size={17} aria-hidden="true"/>}</button>
              </div>
            </div>
            <div className="output-body">
              <CodeEditor value={output} readOnly label="Deobfuscated Lua output"/>
              {!output && <div className="empty-output" aria-hidden="true"><div className="empty-icon"><Braces size={24}/></div><p>No output yet.</p><span>Run deobfuscate to see your code.</span></div>}
            </div>
            <div className="pane-footer"><span><i className="file-dot"/> Lua</span><span><span>{lineCount(output)} {lineCount(output) === 1 ? 'line' : 'lines'}</span><span className="footer-divider">·</span><span>{output ? size(new Blob([output]).size) : '0 B'}</span><span className="encoding"><span className="footer-divider">·</span> UTF-8</span></span></div>
          </div>
        </div>

        <div className="workspace-bottom">
          <div className="run-options">
            <button className="option-toggle" onClick={() => setOptions({...options, guards: !options.guards})} aria-pressed={options.guards}><span className={`checkbox ${options.guards ? 'checked' : ''}`}>{options.guards && <Check size={11} aria-hidden="true"/>}</span> Remove anti-tamper</button>
            <button className="option-toggle" onClick={() => setOptions({...options, formatting: !options.formatting})} aria-pressed={options.formatting}><span className={`checkbox ${options.formatting ? 'checked' : ''}`}>{options.formatting && <Check size={11} aria-hidden="true"/>}</span> Format output</button>
          </div>
          <button className="deobfuscate-button" onClick={run} disabled={status === 'working' || status === 'loading'} title="Ctrl or Command + Enter" aria-keyshortcuts="Control+Enter Meta+Enter">{status === 'working' ? <LoaderCircle className="spin" size={18} aria-hidden="true"/> : <Play size={17} fill="currentColor" aria-hidden="true"/>}{status === 'working' ? 'Deobfuscating…' : 'Deobfuscate'}<CornerDownLeft size={16} aria-hidden="true"/></button>
        </div>
        <div className="status-bar">
          <div className={error ? 'status-message error' : 'status-message'} role="status" aria-live="polite">{status === 'working' || status === 'loading' ? <LoaderCircle size={15} className="spin" aria-hidden="true"/> : error ? <CircleAlert size={15} aria-hidden="true"/> : status === 'done' ? <Check size={15} aria-hidden="true"/> : <i className="status-dot"/>}<span>{error || (status === 'done' && stats?.duration != null ? `Done in ${stats.duration} ms.` : message)}</span></div>
          <div className="status-note"><LockKeyhole size={13} aria-hidden="true"/><span>Runs in your browser</span></div>
        </div>
      </section>
      </>}
    </main>

    {modal && <div className="modal-backdrop" onClick={closeModal}>
      <section className="modal" ref={modalRef} role="dialog" aria-modal="true" aria-label={modal === 'samples' ? 'Sample library' : 'How it works'} onClick={event => event.stopPropagation()}>
        <button className="modal-close" aria-label="Close" onClick={closeModal}><X size={21} aria-hidden="true"/></button>
        {modal === 'samples' ? <>
          <div className="eyebrow"><Layers3 size={16} aria-hidden="true"/> SAMPLES</div>
          <h2>Choose a sample.</h2>
          <p>Load one to try the deobfuscator.</p>
          <div className="sample-cards">{samples.map(item => <button key={item.id} onClick={() => { loadSample(item); closeModal(); }}><FileCode2 size={24} aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.description}</small></span><ArrowRight size={19} aria-hidden="true"/></button>)}</div>
        </> : <>
          <div className="eyebrow"><BookOpen size={16} aria-hidden="true"/> HELP</div>
          <h2>How it works.</h2>
          <p>tung tung deobf reads Dexfuscator 1.0.7 scripts without running them.</p>
          <ol><li><span>01</span><div><strong>Paste or open a script</strong><p>Use Lua or Luau text, or choose a sample.</p></div></li><li><span>02</span><div><strong>Click Deobfuscate</strong><p>The tool decodes the script and rebuilds readable Lua.</p></div></li><li><span>03</span><div><strong>Take the output with you</strong><p>Copy it or download it as a .lua file.</p></div></li></ol>
          <button className="button button-upload" onClick={closeModal}>Back to workspace <ArrowRight size={16} aria-hidden="true"/></button>
        </>}
      </section>
    </div>}
  </div>;
}
