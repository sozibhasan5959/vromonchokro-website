'use client';
import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import { Table, TableRow, TableCell, TableHeader } from '@tiptap/extension-table';
import { useState } from 'react';
import { Bold, Italic, Heading2, Heading3, List, ListOrdered, Quote, Link2, ImagePlus, Table2, Undo2, Redo2, Minus, Code2 } from 'lucide-react';
import { MediaPicker } from './MediaPicker';
import { cn } from '@/lib/cn';

function Tool({ on, label, active, children, disabled }: { on: () => void; label: string; active?: boolean; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={on} disabled={disabled} aria-label={label} title={label} aria-pressed={active}
      className={cn('rounded p-1.5 text-ink-700 hover:bg-sand-200 disabled:opacity-30', active && 'bg-forest-100 text-forest-900')}>
      {children}
    </button>
  );
}

export function RichText({ value, onChange, id, invalid }: { value: string; onChange: (html: string) => void; id: string; invalid?: boolean }) {
  const [picker, setPicker] = useState(false);
  const [source, setSource] = useState(false);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3, 4] }, link: { openOnClick: false, autolink: true } }),
      Image,
      Table.configure({ resizable: false }), TableRow, TableHeader, TableCell,
    ],
    content: value || '',
    editorProps: { attributes: { id, class: 'prose-vc min-h-[220px] max-w-none px-4 py-3 outline-none', 'aria-multiline': 'true', role: 'textbox' } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? '' : e.getHTML()),
  });

  function link(e: Editor) {
    const prev = e.getAttributes('link').href as string | undefined;
    const url = window.prompt('Link URL (leave empty to remove)', prev || 'https://');
    if (url === null) return;
    if (!url) e.chain().focus().unsetLink().run();
    else if (/^(https?:\/\/|\/|mailto:|tel:)/.test(url)) e.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  }

  return (
    <div className={cn('overflow-hidden rounded-md border bg-white focus-within:border-forest-600 focus-within:ring-2 focus-within:ring-forest-600/20', invalid ? 'border-ember-600' : 'border-ink-100')}>
      {editor ? (
        <div className="sticky top-0 z-10 flex flex-wrap gap-0.5 border-b border-ink-100 bg-sand-100/70 px-2 py-1">
          <Tool label="Heading 2" active={editor.isActive('heading', { level: 2 })} on={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}><Heading2 className="size-4" /></Tool>
          <Tool label="Heading 3" active={editor.isActive('heading', { level: 3 })} on={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}><Heading3 className="size-4" /></Tool>
          <Tool label="Bold" active={editor.isActive('bold')} on={() => editor.chain().focus().toggleBold().run()}><Bold className="size-4" /></Tool>
          <Tool label="Italic" active={editor.isActive('italic')} on={() => editor.chain().focus().toggleItalic().run()}><Italic className="size-4" /></Tool>
          <Tool label="Bullet list" active={editor.isActive('bulletList')} on={() => editor.chain().focus().toggleBulletList().run()}><List className="size-4" /></Tool>
          <Tool label="Numbered list" active={editor.isActive('orderedList')} on={() => editor.chain().focus().toggleOrderedList().run()}><ListOrdered className="size-4" /></Tool>
          <Tool label="Quote" active={editor.isActive('blockquote')} on={() => editor.chain().focus().toggleBlockquote().run()}><Quote className="size-4" /></Tool>
          <Tool label="Divider" on={() => editor.chain().focus().setHorizontalRule().run()}><Minus className="size-4" /></Tool>
          <Tool label="Link" active={editor.isActive('link')} on={() => link(editor)}><Link2 className="size-4" /></Tool>
          <Tool label="Image" on={() => setPicker(true)}><ImagePlus className="size-4" /></Tool>
          <Tool label="Table" on={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 className="size-4" /></Tool>
          {editor.isActive('table') ? (
            <>
              <Tool label="Add row" on={() => editor.chain().focus().addRowAfter().run()}><span className="px-1 text-xs font-semibold">+Row</span></Tool>
              <Tool label="Add column" on={() => editor.chain().focus().addColumnAfter().run()}><span className="px-1 text-xs font-semibold">+Col</span></Tool>
              <Tool label="Delete table" on={() => editor.chain().focus().deleteTable().run()}><span className="px-1 text-xs font-semibold text-ember-700">Del table</span></Tool>
            </>
          ) : null}
          <span className="mx-1 w-px bg-ink-100" />
          <Tool label="Undo" disabled={!editor.can().undo()} on={() => editor.chain().focus().undo().run()}><Undo2 className="size-4" /></Tool>
          <Tool label="Redo" disabled={!editor.can().redo()} on={() => editor.chain().focus().redo().run()}><Redo2 className="size-4" /></Tool>
          <Tool label="HTML source" active={source} on={() => { if (source) editor.commands.setContent(value || '', { emitUpdate: false }); setSource(!source); }}><Code2 className="size-4" /></Tool>
        </div>
      ) : null}
      {source ? (
        <textarea aria-label="HTML source" value={value} onChange={(e) => onChange(e.target.value)} className="min-h-[260px] w-full px-4 py-3 font-mono text-xs outline-none" />
      ) : (
        <EditorContent editor={editor} />
      )}
      <MediaPicker open={picker} onClose={() => setPicker(false)} onPick={([src]) => editor?.chain().focus().setImage({ src }).run()} />
    </div>
  );
}
