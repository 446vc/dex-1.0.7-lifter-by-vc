import { useEffect, useRef } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, lineNumbers, highlightActiveLine, highlightActiveLineGutter, keymap } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { StreamLanguage, syntaxHighlighting, HighlightStyle } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { tags } from '@lezer/highlight';

const colors = HighlightStyle.define([
  { tag: tags.keyword, color: '#8ae4bd' },
  { tag: [tags.string, tags.special(tags.string)], color: '#a5cfb9' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: '#586571' },
  { tag: [tags.number, tags.bool, tags.null], color: '#9aabc0' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: '#d4e1ea' },
  { tag: [tags.operator, tags.punctuation], color: '#788995' },
  { tag: tags.variableName, color: '#d5dfe6' },
]);
const theme = EditorView.theme({
  '&': { backgroundColor: '#0c1014', color: '#d5dfe6', height: '100%', fontSize: '12px' },
  '.cm-scroller': { fontFamily: '"JetBrains Mono", monospace', lineHeight: '1.8', overflow: 'auto' },
  '.cm-content': { padding: '17px 0 22px', caretColor: '#79e6b9' },
  '.cm-line': { padding: '0 20px 0 12px' },
  '.cm-gutters': { backgroundColor: '#0c1014', color: '#3f4c58', border: 'none', padding: '17px 0 22px', minWidth: '45px' },
  '.cm-lineNumbers .cm-gutterElement': { padding: '0 10px 0 12px', minWidth: '30px' },
  '.cm-activeLine': { backgroundColor: '#10171c' },
  '.cm-activeLineGutter': { backgroundColor: '#0c1014', color: '#8b9aa6' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: '#244739 !important' },
  '&.cm-focused': { outline: 'none' },
  '.cm-cursor': { borderLeftColor: '#79e6b9' },
  '.cm-tooltip': { backgroundColor: '#151c22', color: '#d5dfe6', border: '1px solid #2a343d' },
}, { dark: true });

export default function CodeEditor({ value, onChange, readOnly = false, label }) {
  const host = useRef(null);
  const view = useRef(null);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(() => {
    const state = EditorState.create({ doc: value, extensions: [
      lineNumbers(), history(), keymap.of([...defaultKeymap, ...historyKeymap]), highlightActiveLine(), highlightActiveLineGutter(),
      StreamLanguage.define(lua), syntaxHighlighting(colors), theme, EditorView.lineWrapping,
      EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly),
      EditorView.contentAttributes.of({ 'aria-label': label, spellcheck: 'false' }),
      EditorView.updateListener.of(update => { if (update.docChanged) callback.current?.(update.state.doc.toString()); }),
    ] });
    view.current = new EditorView({ state, parent: host.current });
    return () => { view.current?.destroy(); view.current = null; };
  }, []);
  useEffect(() => {
    const current = view.current;
    if (current && current.state.doc.toString() !== value) current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value } });
  }, [value]);
  return <div className="editor-host" ref={host} />;
}
