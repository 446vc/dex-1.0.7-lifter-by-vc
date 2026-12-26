import { useEffect, useRef, useState } from 'react';
import { ArrowRight, BookOpen, Check, CheckCheck, ChevronDown, Code2, Copy, CornerDownLeft, Download, FileCheck2, FileCode2, Github, Layers3, LoaderCircle, Maximize2, Minimize2, Play, RotateCcw, Terminal, Upload, X } from 'lucide-react';
import CodeEditor from './CodeEditor.jsx';
import { deobfuscate } from './lib/deobfuscate.js';

const samples = [
  { id: 'gui', name: 'GUI example', description: 'Roblox interface · 42 lines', file: 'gui.obfuscated.lua' },
  { id: 'medium', name: 'Medium script', description: 'Functions & tables · 11 lines', file: 'medium.obfuscated.lua' },
  { id: 'small', name: 'Hello world', description: 'The simplest test · 1 line', file: 'small.obfuscated.lua' },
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
  const [sample, setSample] = useState(samples[0]);
  const [filename, setFilename] = useState('gui.obfuscated.lua');
  const [status, setStatus] = useState('loading');
  const [message, setMessage] = useState('Loading sample…');
  const [stats, setStats] = useState(null);
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState(null);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(null);
  const [activeTab, setActiveTab] = useState('workspace');
  const [options, setOptions] = useState({ guards: true, formatting: true });
  const [error, setError] = useState('');
  const fileInput = useRef(null);
  const timer = useRef(null);

  async function loadSample(item) {
    setMenu(false); setSample(item); setFilename(item.file); setStatus('loading'); setMessage('Loading sample…'); setError('');
    try {
      const response = await fetch(`/samples/${item.id}.obfuscated.lua`);
      if (!response.ok) throw new Error('Sample unavailable');
      const obfuscated = await response.text();
      const result = deobfuscate(obfuscated, options);
      setInput(formatInput(obfuscated)); setOutput(result.code); setStats(result.stats);
      setStatus('ready'); setMessage('Sample loaded');
    } catch { setStatus('error'); setError('Could not load the sample. Please try again.'); }
  }

  useEffect(() => { loadSample(samples[0]); return () => clearTimeout(timer.current); }, []);
  useEffect(() => { function escape(e) { if (e.key === 'Escape') { setMenu(false); setModal(null); setExpanded(null); setActiveTab('workspace'); } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); } } window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape); }, [input, options, status]);

  async function run() {
    if (!input.trim()) { setError('Paste Lua code or upload a file to get started.'); return; }
    setStatus('working'); setMessage('Deobfuscating…'); setError('');
    await new Promise(resolve => setTimeout(resolve, 80));
    try {
      const result = deobfuscate(input, options);
      setOutput(result.code); setStats(result.stats); setStatus('done'); setMessage('Deobfuscation complete');
    } catch (e) { setStatus('error'); setError(e.message); setMessage('Could not deobfuscate'); }
  }

  async function copy() {
    if (!output) return;
    try { await navigator.clipboard.writeText(output); setCopied(true); clearTimeout(timer.current); timer.current = setTimeout(() => setCopied(false), 1800); }
    catch { setError('Clipboard access is unavailable. Select and copy the output manually.'); }
  }

  function download() {
    if (!output) return;
    const url = URL.createObjectURL(new Blob([output], { type: 'text/plain' }));
    const a = document.createElement('a'); a.href = url; a.download = filename.replace(/\.obfuscated(?=\.)/i, '').replace(/\.(lua|luau|txt)$/i, '.clean.lua'); a.click(); URL.revokeObjectURL(url);
  }

  async function upload(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('Please choose a file smaller than 5 MB.'); return; }
    setInput(await file.text()); setFilename(file.name); setOutput(''); setStats(null); setStatus('ready'); setMessage('File ready'); setError(''); setSample(null);
  }

  const size = n => n == null ? '—' : n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`;
  const lineCount = value => value.trim() ? value.trimEnd().split('\n').length : 0;
  const cleanFilename = filename.replace(/\.obfuscated(?=\.)/i, '').replace(/\.(lua|luau|txt)$/i, '.clean.lua');
  return <div className="app-shell">
    <header className="site-header"><div className="header-inner">
      <a className="logo-link" href="#" onClick={e => { e.preventDefault(); setActiveTab('workspace'); setModal(null); }} aria-label="vcthings home"><Logo /></a>
      <nav className="header-actions" aria-label="Main navigation">
        <button className={activeTab === 'workspace' ? 'header-action active' : 'header-action'} title="Workspace" aria-label="Workspace" aria-current={activeTab === 'workspace' ? 'page' : undefined} onClick={() => { setActiveTab('workspace'); setModal(null); }}><Code2 aria-hidden="true"/></button>
        <button className={activeTab === 'samples' ? 'header-action active' : 'header-action'} title="Samples" aria-label="Samples" onClick={() => { setActiveTab('samples'); setModal('samples'); }}><Layers3 aria-hidden="true"/></button>
        <button className={modal === 'how' ? 'header-action active' : 'header-action'} title="How it works" aria-label="How it works" onClick={() => setModal('how')}><BookOpen aria-hidden="true"/></button>
        <a className="header-action" href="https://github.com/446vc/dex-1.0.7-lifter-by-vc" target="_blank" rel="noreferrer" title="GitHub" aria-label="GitHub"><Github aria-hidden="true"/></a>
      </nav>
    </div></header>

    <main>
      <section className="hero"><h1>Lua deobfuscator<span>.</span></h1><p>Paste your code or upload a file.</p></section>

      <section className="workspace" aria-label="Deobfuscation workspace">
        <div className="workspace-toolbar">
          <div className="workspace-title"><Terminal size={18} aria-hidden="true"/><span>Workspace</span><span className="toolbar-separator"/><span className="workspace-subtitle">Lua / Luau</span></div>
          <div className="workspace-actions">
            <div className="sample-control"><button className="button button-subtle" onClick={() => setMenu(!menu)} aria-expanded={menu}><Layers3 size={15} aria-hidden="true"/><span>Load sample</span><ChevronDown size={14} aria-hidden="true"/></button>{menu && <><button className="menu-backdrop" aria-label="Close sample menu" onClick={() => setMenu(false)}/><div className="sample-menu"><div className="menu-heading">DEXFUSCATOR 1.0.7 SAMPLES</div>{samples.map(item => <button key={item.id} onClick={() => loadSample(item)}><FileCode2 size={17} aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.description}</small></span>{sample?.id === item.id && <Check size={15} aria-hidden="true"/>}</button>)}</div></>}</div>
            <button className="button button-upload" onClick={() => fileInput.current?.click()}><Upload size={15} aria-hidden="true"/> Upload file</button>
            <input ref={fileInput} type="file" accept=".lua,.luau,.txt" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }}/>
          </div>
        </div>

        <div className={`editor-grid ${expanded ? `expanded-${expanded}` : ''}`}>
          <div className="editor-pane input-pane">
            <div className="pane-header"><div className="pane-heading"><FileCode2 size={17} aria-hidden="true"/><div><span className="pane-label">Input</span><span className="pane-file" title={filename}>{filename}</span></div></div><div className="pane-tools"><button title="Reset input" aria-label="Reset input" onClick={() => { if (sample) loadSample(sample); else { setInput(''); setOutput(''); setStats(null); setStatus('ready'); setMessage('Ready to deobfuscate'); setError(''); } }}><RotateCcw size={16} aria-hidden="true"/></button><button title={expanded === 'input' ? 'Restore editor' : 'Expand input'} aria-label="Expand input" aria-pressed={expanded === 'input'} onClick={() => setExpanded(expanded === 'input' ? null : 'input')}>{expanded === 'input' ? <Minimize2 size={16} aria-hidden="true"/> : <Maximize2 size={16} aria-hidden="true"/>}</button></div></div>
            <CodeEditor value={input} onChange={value => { setInput(value); if (error) setError(''); if (status === 'done') { setStatus('ready'); setMessage('Ready to deobfuscate'); } }} label="Obfuscated Lua input" placeholderText="Paste Lua or Luau code here…"/>
            <div className="pane-footer"><span><i className="file-dot"/> Lua</span><span><span>{lineCount(input)} {lineCount(input) === 1 ? 'line' : 'lines'}</span><span className="footer-divider">·</span><span>{input ? size(new Blob([input]).size) : '0 B'}</span><span className="encoding"><span className="footer-divider">·</span> UTF-8</span></span></div>
          </div>
          <div className="editor-pane output-pane">
            <div className="pane-header"><div className="pane-heading"><FileCheck2 size={17} aria-hidden="true"/><div><span className="pane-label">Output</span><span className="pane-file" title={cleanFilename}>{cleanFilename}</span></div></div><div className="pane-tools"><button title={copied ? 'Copied' : 'Copy output'} aria-label="Copy output" onClick={copy} disabled={!output}>{copied ? <Check size={16} aria-hidden="true"/> : <Copy size={16} aria-hidden="true"/>}</button><button title="Download output" aria-label="Download output" onClick={download} disabled={!output}><Download size={16} aria-hidden="true"/></button><button title={expanded === 'output' ? 'Restore editor' : 'Expand output'} aria-label="Expand output" aria-pressed={expanded === 'output'} onClick={() => setExpanded(expanded === 'output' ? null : 'output')}>{expanded === 'output' ? <Minimize2 size={16} aria-hidden="true"/> : <Maximize2 size={16} aria-hidden="true"/>}</button></div></div>
            <CodeEditor value={output} readOnly label="Deobfuscated Lua output" placeholderText="Deobfuscated code will appear here."/>
            <div className="pane-footer"><span><i className="file-dot"/> Lua</span><span><span>{lineCount(output)} {lineCount(output) === 1 ? 'line' : 'lines'}</span><span className="footer-divider">·</span><span>{output ? size(new Blob([output]).size) : '0 B'}</span><span className="encoding"><span className="footer-divider">·</span> UTF-8</span></span></div>
          </div>
        </div>

        <div className="workspace-bottom"><div className="run-options"><button className="option-toggle" onClick={() => setOptions({...options, guards: !options.guards})} aria-pressed={options.guards}><span className={`checkbox ${options.guards ? 'checked' : ''}`}>{options.guards && <Check size={10} aria-hidden="true"/>}</span> Remove anti-tamper</button><button className="option-toggle" onClick={() => setOptions({...options, formatting: !options.formatting})} aria-pressed={options.formatting}><span className={`checkbox ${options.formatting ? 'checked' : ''}`}>{options.formatting && <Check size={10} aria-hidden="true"/>}</span> Format output</button></div><button className="deobfuscate-button" onClick={run} disabled={status === 'working' || status === 'loading'} title="Ctrl or Command + Enter" aria-keyshortcuts="Control+Enter Meta+Enter">{status === 'working' ? <LoaderCircle className="spin" size={17} aria-hidden="true"/> : <Play size={16} fill="currentColor" aria-hidden="true"/>}{status === 'working' ? 'Deobfuscating…' : 'Deobfuscate'}<CornerDownLeft size={15} aria-hidden="true"/></button></div>
        <div className="status-bar"><div className={status === 'error' ? 'status-message error' : 'status-message'} role="status" aria-live="polite">{status === 'working' || status === 'loading' ? <LoaderCircle size={13} className="spin" aria-hidden="true"/> : status === 'error' ? <X size={13} aria-hidden="true"/> : <CheckCheck size={14} aria-hidden="true"/>}<span>{error || message}</span></div><div className="status-stats"><span>Dexfuscator 1.0.7</span><span className="footer-divider">/</span><span>{stats?.duration != null ? `${stats.duration} ms` : 'Ready'}</span><span className="status-dot"/></div></div>
      </section>

    </main>

    <footer>made by claude ai</footer>

    {modal && <div className="modal-backdrop" onClick={() => { setModal(null); setActiveTab('workspace'); }}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'samples' ? 'Sample library' : 'How it works'} onClick={e => e.stopPropagation()}><button className="modal-close" aria-label="Close" onClick={() => { setModal(null); setActiveTab('workspace'); }}><X size={19} aria-hidden="true"/></button>{modal === 'samples' ? <><div className="eyebrow"><Layers3 size={15} aria-hidden="true"/> SAMPLES</div><h2>Choose a sample.</h2><p>Three Dexfuscator 1.0.7 scripts are available.</p><div className="sample-cards">{samples.map(item => <button key={item.id} onClick={() => { loadSample(item); setModal(null); setActiveTab('workspace'); }}><FileCode2 size={24} aria-hidden="true"/><span><strong>{item.name}</strong><small>{item.description}</small></span><ArrowRight size={18} aria-hidden="true"/></button>)}</div></> : <><div className="eyebrow"><BookOpen size={15} aria-hidden="true"/> HOW IT WORKS</div><h2>How it works.</h2><p>vcthings reads the payload without running your script.</p><ol><li><span>01</span><div><strong>Decode the payload</strong><p>Read the strings and embedded bytecode.</p></div></li><li><span>02</span><div><strong>Rebuild the syntax tree</strong><p>Recover constants, expressions and control flow.</p></div></li><li><span>03</span><div><strong>Output readable Lua</strong><p>Remove protection code and format the result.</p></div></li></ol><button className="button button-upload" onClick={() => setModal(null)}>Back to workspace <ArrowRight size={15} aria-hidden="true"/></button></>}</section></div>}
  </div>;
}
