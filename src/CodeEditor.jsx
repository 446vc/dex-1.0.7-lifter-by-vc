import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers, highlightActiveLine, highlightActiveLineGutter, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { tags } from '@lezer/highlight';

const colors = HighlightStyle.define([
  { tag: tags.keyword, color: '#ffd6fb' },
  { tag: [tags.string, tags.special(tags.string)], color: '#f282ff' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#c9a0dc' },
  { tag: [tags.number, tags.bool, tags.null], color: '#e4a8ff' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#ffd6fb' },
  { tag: [tags.operator, tags.punctuation], color: '#caa8dc' },
  { tag: tags.variableName, color: '#f1ddfb' },
]);
const theme = EditorView.theme({
  '&': { backgroundColor: '#3a1050', color: '#f1ddfb', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", monospace', lineHeight: '1.75', overflow: 'auto' },
  '.cm-content': { padding: '17px 0 22px', caretColor: '#ff9cf6' },
  '.cm-line': { padding: '0 19px 0 11px' },
  '.cm-gutters': { backgroundColor: '#3a1050', color: '#c9a0dc', border: 'none', padding: '17px 0 22px', minWidth: '46px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px', minWidth: '30px' },
  '.cm-activeLine': { backgroundColor: '#4a1766' },
  '.cm-activeLineGutter': { backgroundColor: '#3a1050', color: '#f282ff' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#8a35b3 !important' },
  '.cm-placeholder': { color: '#c9a0dc', fontStyle: 'normal' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: '#ff9cf6' },
  '.cm-tooltip': { backgroundColor: '#5a1f7a', color: '#f1ddfb', border: '1px solid #a45ac8' },
}, { dark: true });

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
