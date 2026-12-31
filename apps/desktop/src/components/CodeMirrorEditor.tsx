import { useEffect, useRef } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { EditorState } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

function languageExtension(name: string) {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'js' || ext === 'ts' || ext === 'jsx' || ext === 'tsx') return javascript({ typescript: ext === 'ts' || ext === 'tsx' });
  if (ext === 'html' || ext === 'htm') return html();
  if (ext === 'css') return css();
  if (ext === 'py') return python();
  return [];
}

export default function CodeMirrorEditor({ value, onChange, fileName }: { value: string; onChange: (v: string) => void; fileName: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const state = EditorState.create({
      doc: value,
      extensions: [basicSetup, oneDark, languageExtension(fileName), EditorView.updateListener.of((u: any) => {
        if (u.docChanged) onChange(u.state.doc.toString());
      })],
    });
    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileName]);

  useEffect(() => {
    const view = viewRef.current;
    if (view && value !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
    }
  }, [value]);

  return <div ref={containerRef} style={{ height: '100%', width: '100%' }} />;
}
