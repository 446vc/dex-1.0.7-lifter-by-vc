import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, ArrowRight, ArrowUpRight, BookOpen, Check, CheckCheck, ChevronDown, ChevronRight, Code2, Copy, FileCode2, Github, Layers3, LoaderCircle, Maximize2, Minus, Play, Plus, RotateCcw, ShieldCheck, Sparkles, Terminal, Upload, X } from 'lucide-react';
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

function Logo({ small = false }) {
  return <div className={`brand ${small ? 'brand-small' : ''}`}><span className="brand-mark"><svg viewBox="0 0 28 28" fill="none" aria-hidden="true"><path d="M6 5h8l8 9-8 9H6l8-9-8-9Z" fill="currentColor"/><path d="M14 5h8l-5 6-3-3V5Zm0 18h8l-5-6-3 3v3Z" fill="currentColor" opacity=".42"/></svg></span><span>dex<span className="brand-light">lift</span><span className="brand-period">.</span></span></div>;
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

  async function loadSample(item, initial = false) {
    setMenu(false); setSample(item); setFilename(item.file); setStatus('loading'); setMessage('Loading sample…'); setError('');
    try {
      const response = await fetch(`/samples/${item.id}.obfuscated.lua`);
      if (!response.ok) throw new Error('Sample unavailable');
      const obfuscated = await response.text();
      const result = deobfuscate(obfuscated, options);
      setInput(formatInput(obfuscated)); setOutput(result.code); setStats(result.stats);
      setStatus('ready'); setMessage(initial ? 'Sample loaded · ready to deobfuscate' : 'Sample loaded');
    } catch { setStatus('error'); setError('Could not load the sample. Please try again.'); }
  }

  useEffect(() => { loadSample(samples[0], true); return () => clearTimeout(timer.current); }, []);
  useEffect(() => { function escape(e) { if (e.key === 'Escape') { setMenu(false); setModal(null); setExpanded(null); } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); } } window.addEventListener('keydown', escape); return () => window.removeEventListener('keydown', escape); }, [input, options, status]);

  async function run() {
    if (!input.trim()) { setError('Paste Lua code or upload a file to get started.'); return; }
    setStatus('working'); setMessage('Analyzing payload…'); setError('');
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
  return <div className="app-shell">
    <header className="site-header"><div className="header-inner">
      <a className="logo-link" href="#" onClick={e => { e.preventDefault(); setActiveTab('workspace'); }} aria-label="Dexlift home"><Logo /></a>
      <nav aria-label="Main navigation"><button className={activeTab === 'workspace' ? 'nav-link active' : 'nav-link'} onClick={() => { setActiveTab('workspace'); setModal(null); }}>Workspace</button><button className={activeTab === 'samples' ? 'nav-link active' : 'nav-link'} onClick={() => { setActiveTab('samples'); setModal('samples'); }}>Samples <span className="nav-count">3</span></button><button className="nav-link" onClick={() => setModal('how')}>How it works <ArrowUpRight size={13}/></button></nav>
      <div className="header-right"><span className="local-status"><i/> All systems local</span><a className="github-link" href="https://github.com/446vc/dex-1.0.7-lifter-by-vc" target="_blank" rel="noreferrer"><Github size={17}/><span>GitHub</span><ArrowUpRight size={13}/></a></div>
    </div></header>

    <main>
      <section className="hero"><div><div className="eyebrow"><span/> DEXFUSCATOR / 1.0.7</div><h1>From noise to <span>code.</span></h1><p>A static deobfuscator for Lua & Luau. Read what’s really there.</p></div><div className="hero-aside"><div className="version-pill"><span className="version-dot"/> v1.0.7 <span className="version-divider"/> supported</div><div className="hero-note"><ShieldCheck size={14}/> No execution. No uploads.</div></div></section>

      <section className="workspace" aria-label="Deobfuscation workspace">
        <div className="workspace-toolbar"><div className="workspace-title"><Terminal size={18}/><span>Workspace</span><span className="toolbar-separator"/><span className="workspace-subtitle">Lua / Luau</span></div><div className="workspace-actions"><div className="sample-control"><button className="button button-subtle" onClick={() => setMenu(!menu)} aria-expanded={menu}><Layers3 size={15}/><span>Load sample</span><ChevronDown size={14}/></button>{menu && <><button className="menu-backdrop" aria-label="Close sample menu" onClick={() => setMenu(false)}/><div className="sample-menu"><div className="menu-heading">DEXFUSCATOR 1.0.7 SAMPLES</div>{samples.map(item => <button key={item.id} onClick={() => loadSample(item)}><FileCode2 size={17}/><span><strong>{item.name}</strong><small>{item.description}</small></span>{sample?.id === item.id && <Check size={15}/>}</button>)}</div></>}</div><button className="button button-upload" onClick={() => fileInput.current?.click()}><Upload size={15}/> Upload file</button><input ref={fileInput} type="file" accept=".lua,.luau,.txt" hidden onChange={e => { upload(e.target.files?.[0]); e.target.value = ''; }}/></div></div>

        <div className={`editor-grid ${expanded ? `expanded-${expanded}` : ''}`}>
          <div className="editor-pane input-pane"><div className="pane-header"><div className="pane-heading"><span className="pane-dot input-dot"/><span>INPUT</span><span className="pane-file">{filename}</span></div><div className="pane-tools"><button title="Reset input" aria-label="Reset input" onClick={() => { if (sample) loadSample(sample); else { setInput(''); setOutput(''); setStats(null); setStatus('ready'); } }}><RotateCcw size={15}/></button><button title={expanded === 'input' ? 'Restore editor' : 'Expand input'} aria-label="Expand input" onClick={() => setExpanded(expanded === 'input' ? null : 'input')}>{expanded === 'input' ? <Minus size={15}/> : <Maximize2 size={15}/>}</button></div></div><CodeEditor value={input} onChange={value => { setInput(value); if (status === 'done') { setStatus('ready'); setMessage('Ready to deobfuscate'); } }} label="Obfuscated Lua input"/><div className="pane-footer"><span><i className="file-dot"/> Lua</span><span>{input ? size(new Blob([input]).size) : '0 B'} <span className="footer-divider">|</span> UTF-8</span></div></div>
          <div className="editor-pane output-pane"><div className="pane-header"><div className="pane-heading"><span className="pane-dot output-dot"/><span>OUTPUT</span><span className="pane-file">{filename.replace(/\.obfuscated(?=\.)/i, '').replace(/\.(lua|luau|txt)$/i, '.clean.lua')}</span></div><div className="pane-tools"><button title="Copy output" aria-label="Copy output" onClick={copy}>{copied ? <Check size={15}/> : <Copy size={15}/>}</button><button title="Download output" aria-label="Download output" onClick={download}><ArrowDownToLine size={15}/></button><button title={expanded === 'output' ? 'Restore editor' : 'Expand output'} aria-label="Expand output" onClick={() => setExpanded(expanded === 'output' ? null : 'output')}>{expanded === 'output' ? <Minus size={15}/> : <Maximize2 size={15}/>}</button></div></div><CodeEditor value={output} readOnly label="Deobfuscated Lua output"/><div className="pane-footer"><span><i className="file-dot"/> Lua</span><span>{output ? size(new Blob([output]).size) : '0 B'} <span className="footer-divider">|</span> UTF-8</span></div></div>
        </div>

        <div className="workspace-bottom"><div className="run-options"><button className="option-toggle" onClick={() => setOptions({...options, guards: !options.guards})} aria-pressed={options.guards}><span className={`checkbox ${options.guards ? 'checked' : ''}`}>{options.guards && <Check size={10}/>}</span> Remove anti-tamper</button><button className="option-toggle" onClick={() => setOptions({...options, formatting: !options.formatting})} aria-pressed={options.formatting}><span className={`checkbox ${options.formatting ? 'checked' : ''}`}>{options.formatting && <Check size={10}/>}</span> Format output</button></div><button className="deobfuscate-button" onClick={run} disabled={status === 'working' || status === 'loading'}>{status === 'working' ? <LoaderCircle className="spin" size={17}/> : <Play size={16} fill="currentColor"/>}{status === 'working' ? 'Deobfuscating…' : 'Deobfuscate'}<span>↵</span></button></div>
        <div className="status-bar"><div className={status === 'error' ? 'status-message error' : 'status-message'}>{status === 'working' || status === 'loading' ? <LoaderCircle size={13} className="spin"/> : status === 'error' ? <X size={13}/> : <CheckCheck size={14}/>}<span>{error || message}</span></div><div className="status-stats"><span>Dexfuscator 1.0.7</span><span className="footer-divider">/</span><span>{stats?.duration != null ? `${stats.duration} ms` : 'Ready'}</span><span className="status-dot"/></div></div>
      </section>

      <section className="feature-row"><div className="feature"><div className="feature-icon"><ShieldCheck size={19}/></div><div><h2>Static by design</h2><p>Your code is never executed.</p></div></div><div className="feature"><div className="feature-icon"><Code2 size={19}/></div><div><h2>Built for Dexfuscator</h2><p>Purpose-built for v1.0.7.</p></div></div><div className="feature"><div className="feature-icon"><Layers3 size={19}/></div><div><h2>Real samples. Real results.</h2><p>Three probes from the repository.</p></div></div><button className="feature feature-link" onClick={() => setModal('how')}><div className="feature-icon"><BookOpen size={19}/></div><div><h2>See how it works <ArrowUpRight size={13}/></h2><p>Peek under the hood.</p></div></button></section>
    </main>

    <footer><div><Logo small/><span className="footer-copy">A little clarity goes a long way.</span></div><span>Made for the curious. <span className="footer-dot">·</span> Open source.</span></footer>

    {modal && <div className="modal-backdrop" onClick={() => { setModal(null); setActiveTab('workspace'); }}><section className="modal" role="dialog" aria-modal="true" aria-label={modal === 'samples' ? 'Sample library' : 'How it works'} onClick={e => e.stopPropagation()}><button className="modal-close" aria-label="Close" onClick={() => { setModal(null); setActiveTab('workspace'); }}><X size={19}/></button>{modal === 'samples' ? <><div className="eyebrow"><span/> SAMPLE LIBRARY</div><h2>Real code. Real samples.</h2><p>Three Dexfuscator 1.0.7 probes from the repository.</p><div className="sample-cards">{samples.map(item => <button key={item.id} onClick={() => { loadSample(item); setModal(null); setActiveTab('workspace'); }}><FileCode2 size={24}/><span><strong>{item.name}</strong><small>{item.description}</small></span><ArrowRight size={18}/></button>)}</div></> : <><div className="eyebrow"><span/> UNDER THE HOOD</div><h2>No magic. Just static analysis.</h2><p>Dexlift reads the payload without running your script.</p><ol><li><span>01</span><div><strong>Unpack the payload</strong><p>Decode the fragmented strings and embedded bytecode.</p></div></li><li><span>02</span><div><strong>Reconstruct the syntax tree</strong><p>Recover constants, expressions and control flow.</p></div></li><li><span>03</span><div><strong>Lift readable Lua</strong><p>Remove protection scaffolding and format the result.</p></div></li></ol><button className="button button-upload" onClick={() => setModal(null)}>Back to workspace <ArrowRight size={15}/></button></>}</section></div>}
  </div>;
}
