import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Braces, Check, ChevronDown, CircleAlert, Code2, Copy, CornerDownLeft, Download, FileCheck2, FileCode2, Github, Layers3, LoaderCircle, LockKeyhole, Maximize2, Minimize2, Play, RotateCcw, Upload, X } from 'lucide-react';
import CodeEditor from './CodeEditor.jsx';
import { deobfuscate } from './lib/deobfuscate.js';

const samples = [
  { id: 'small', name: 'Hello world', description: 'One line', file: 'small.obfuscated.lua' },
  { id: 'medium', name: 'Medium script', description: 'Functions and tables', file: 'medium.obfuscated.lua' },
  { id: 'gui', name: 'GUI example', description: 'Roblox interface', file: 'gui.obfuscated.lua' },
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

function Logo() {
  return <span className="brand">vc<span className="brand-light">things</span></span>;
}

export default function App() {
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
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && !modal) { event.preventDefault(); run(); }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [input, options, status, modal]);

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
    <header className="site-header">
      <div className="header-inner">
        <a className="logo-link" href="#" onClick={event => { event.preventDefault(); closeModal(); }} aria-label="vcthings home"><Logo /></a>
        <nav className="header-actions" aria-label="Main navigation">
          <button className={modal === 'samples' ? 'header-action active' : 'header-action'} title="Samples" aria-label="Samples" onClick={event => openModal('samples', event)}><Layers3 aria-hidden="true"/><span>Samples</span></button>
          <button className={modal === 'how' ? 'header-action active' : 'header-action'} title="How it works" aria-label="How it works" onClick={event => openModal('how', event)}><BookOpen aria-hidden="true"/><span>Help</span></button>
          <a className="header-action header-github" href="https://github.com/446vc/dex-1.0.7-lifter-by-vc" target="_blank" rel="noreferrer" title="GitHub" aria-label="GitHub"><Github aria-hidden="true"/></a>
        </nav>
      </div>
    </header>

    <main>
      <section className="hero" aria-labelledby="page-title">
        <h1 id="page-title">Make Lua readable<span>.</span></h1>
        <p>Paste a script or open a file to get started.</p>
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
              {!output && <div className="empty-output" aria-hidden="true"><div className="empty-icon"><Braces size={24}/></div><p>Nothing here yet.</p><span>Your readable code will show up here.</span></div>}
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
    </main>

    <footer>made by claude ai</footer>

    {modal && <div className="modal-backdrop" onClick={closeModal}>
      <section className="modal" ref={modalRef} role="dialog" aria-modal="true" aria-label={modal === 'samples' ? 'Sample library' : 'How it works'} onClick={event => event.stopPropagation()}>
        <button className="modal-close" aria-label="Close" onClick={closeModal}><X size={21} aria-hidden="true"/></button>
        {modal === 'samples' ? <>
          <div className="eyebrow"><Layers3 size={16} aria-hidden="true"/> SAMPLES</div>
          <h2>Try it with a sample.</h2>
          <p>Pick a script to see what comes out.</p>
          <div className="sample-cards">{samples.map(item => <button key={item.id} onClick={() => { loadSample(item); closeModal(); }}><FileCode2 size={24} aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.description}</small></span><ArrowRight size={19} aria-hidden="true"/></button>)}</div>
        </> : <>
          <div className="eyebrow"><BookOpen size={16} aria-hidden="true"/> HELP</div>
          <h2>How it works.</h2>
          <p>vcthings reads Dexfuscator 1.0.7 scripts without running them.</p>
          <ol><li><span>01</span><div><strong>Paste or open a script</strong><p>Use Lua or Luau text, or choose a sample.</p></div></li><li><span>02</span><div><strong>Click Deobfuscate</strong><p>The tool decodes the script and rebuilds readable Lua.</p></div></li><li><span>03</span><div><strong>Take the output with you</strong><p>Copy it or download it as a .lua file.</p></div></li></ol>
          <button className="button button-upload" onClick={closeModal}>Back to workspace <ArrowRight size={16} aria-hidden="true"/></button>
        </>}
      </section>
    </div>}
  </div>;
}
