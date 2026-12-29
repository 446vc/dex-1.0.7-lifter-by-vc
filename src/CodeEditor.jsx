import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers, highlightActiveLine, highlightActiveLineGutter, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { tags } from '@lezer/highlight';

const colors = HighlightStyle.define([
  { tag: tags.keyword, color: '#b30fe6', fontWeight: '600' },
  { tag: [tags.string, tags.special(tags.string)], color: '#8a0fb0' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#7a6382' },
  { tag: [tags.number, tags.bool, tags.null], color: '#9d0cd0' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#140a18', fontWeight: '600' },
  { tag: [tags.operator, tags.punctuation], color: '#5e4566' },
  { tag: tags.variableName, color: '#140a18' },
]);
const theme = EditorView.theme({
  '&': { backgroundColor: '#ffffff', color: '#140a18', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", monospace', lineHeight: '1.75', overflow: 'auto' },
  '.cm-content': { padding: '17px 0 22px', caretColor: '#c21bf0' },
  '.cm-line': { padding: '0 19px 0 11px' },
  '.cm-gutters': { backgroundColor: '#ffffff', color: '#7a6382', border: 'none', padding: '17px 0 22px', minWidth: '46px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px', minWidth: '30px' },
  '.cm-activeLine': { backgroundColor: '#fbf0ff' },
  '.cm-activeLineGutter': { backgroundColor: '#ffffff', color: '#b30fe6' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#f0c8ff !important' },
  '.cm-placeholder': { color: '#7a6382', fontStyle: 'normal' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: '#c21bf0' },
  '.cm-tooltip': { backgroundColor: '#ffffff', color: '#140a18', border: '1px solid #cf7cf0' },
}, { dark: false });

export default function CodeEditor({ value, onChange, readOnly = false, label, placeholderText = '' }) {
  const host = useRef(null);
  const view = useRef(null);
  const callback = useRef(onChange);
  const syncing = useRef(false);
  callback.current = onChange;
  useEffect(() => {
    const state = EditorState.create({ doc: value, extensions: [
      lineNumbers(), history(), keymap.of([...defaultKeymap, ...historyKeymap]), highlightActiveLine(), highlightActiveLineGutter(),
      StreamLanguage.define(lua), syntaxHighlighting(colors), theme, EditorView.lineWrapping, placeholder(placeholderText),
      EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly),
      EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' }),
      EditorView.updateListener.of(update => { if (update.docChanged && !syncing.current) callback.current?.(update.state.doc.toString()); }),
    ] });
    view.current = new EditorView({ state, parent: host.current });
    return () => { view.current?.destroy(); view.current = null; };
  }, []);
  useEffect(() => {
    const current = view.current;
    if (current && current.state.doc.toString() !== value) {
      syncing.current = true;
      current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
      syncing.current = false;
    }
  }, [value]);
  return <div className="editor-host" ref={host} />;
}
