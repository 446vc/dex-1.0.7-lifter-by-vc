import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers, highlightActiveLine, highlightActiveLineGutter, keymap, placeholder } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { tags } from '@lezer/highlight';

const colors = HighlightStyle.define([
  { tag: tags.keyword, color: '#f1f1f1' },
  { tag: [tags.string, tags.special(tags.string)], color: '#bcbcbc' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#737373' },
  { tag: [tags.number, tags.bool, tags.null], color: '#d0d0d0' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#ededed' },
  { tag: [tags.operator, tags.punctuation], color: '#8b8b8b' },
  { tag: tags.variableName, color: '#d8d8d8' },
]);
const theme = EditorView.theme({
  '&': { backgroundColor: '#101010', color: '#dedede', height: '100%', fontSize: '13px' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", monospace', lineHeight: '1.75', overflow: 'auto' },
  '.cm-content': { padding: '17px 0 22px', caretColor: '#ffffff' },
  '.cm-line': { padding: '0 19px 0 11px' },
  '.cm-gutters': { backgroundColor: '#101010', color: '#747474', border: 'none', padding: '17px 0 22px', minWidth: '46px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px', minWidth: '30px' },
  '.cm-activeLine': { backgroundColor: '#1b1b1b' },
  '.cm-activeLineGutter': { backgroundColor: '#101010', color: '#b0b0b0' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#3b3b3b !important' },
  '.cm-placeholder': { color: '#858585', fontStyle: 'normal' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: '#ffffff' },
  '.cm-tooltip': { backgroundColor: '#191919', color: '#e5e5e5', border: '1px solid #343434' },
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
