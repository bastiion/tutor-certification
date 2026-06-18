/**
 * Lightweight WYSIWYG editor for optional course descriptions.
 * Uses @tiptap/core directly (no @tiptap/react) to avoid duplicate-React issues
 * in Bun production bundles. Stores content as Markdown via tiptap-markdown.
 */

import { useEffect, useRef } from "react";
import { Editor } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "tiptap-markdown";

interface CourseDescriptionEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  disabled?: boolean;
}

function toolbarButtonClass(active: boolean): string {
  return [
    "rounded border px-2 py-1 text-xs font-medium transition-colors",
    active
      ? "border-amber-600 bg-amber-100 text-amber-900"
      : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50",
    "disabled:cursor-not-allowed disabled:opacity-50",
  ].join(" ");
}

function readMarkdown(editor: Editor): string {
  const storage = editor.storage as { markdown?: { getMarkdown(): string } };
  return storage.markdown?.getMarkdown() ?? editor.getText();
}

export function CourseDescriptionEditor({
  value,
  onChange,
  disabled = false,
}: CourseDescriptionEditorProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const host = hostRef.current;
    if (host === null) {
      return;
    }

    const editor = new Editor({
      element: host,
      extensions: [
        StarterKit.configure({
          heading: { levels: [2, 3] },
        }),
        Markdown.configure({
          html: false,
          transformPastedText: true,
        }),
      ],
      content: value,
      editable: !disabled,
      onUpdate: ({ editor: currentEditor }) => {
        onChangeRef.current(readMarkdown(currentEditor));
      },
      editorProps: {
        attributes: {
          class: "min-h-[8rem] focus:outline-none",
        },
      },
    });

    editorRef.current = editor;

    const toolbar = toolbarRef.current;
    if (toolbar !== null) {
      const rerenderToolbar = (): void => {
        toolbar.querySelectorAll<HTMLButtonElement>("button[data-cmd]").forEach((btn) => {
          const cmd = btn.dataset.cmd;
          if (cmd === "bold") {
            btn.className = toolbarButtonClass(editor.isActive("bold"));
          } else if (cmd === "italic") {
            btn.className = toolbarButtonClass(editor.isActive("italic"));
          } else if (cmd === "h2") {
            btn.className = toolbarButtonClass(editor.isActive("heading", { level: 2 }));
          } else if (cmd === "list") {
            btn.className = toolbarButtonClass(editor.isActive("bulletList"));
          }
        });
      };
      editor.on("selectionUpdate", rerenderToolbar);
      editor.on("transaction", rerenderToolbar);
      rerenderToolbar();
    }

    return () => {
      editor.destroy();
      editorRef.current = null;
    };
    // Mount once; external value sync handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor === null) {
      return;
    }
    editor.setEditable(!disabled);
  }, [disabled]);

  useEffect(() => {
    const editor = editorRef.current;
    if (editor === null) {
      return;
    }
    const current = readMarkdown(editor);
    if (value !== current) {
      editor.commands.setContent(value);
    }
  }, [value]);

  function runCommand(action: () => void): void {
    if (disabled) {
      return;
    }
    action();
    editorRef.current?.commands.focus();
  }

  return (
    <div
      className="overflow-hidden rounded-lg border border-stone-300 bg-white shadow-sm"
      data-cy="session-description-editor"
    >
      <div
        ref={toolbarRef}
        className="flex flex-wrap gap-1 border-b border-stone-200 bg-stone-50 px-2 py-1.5"
        data-cy="session-description-toolbar"
      >
        <button
          type="button"
          data-cmd="bold"
          disabled={disabled}
          onClick={() => runCommand(() => editorRef.current?.chain().focus().toggleBold().run())}
          className={toolbarButtonClass(false)}
          data-cy="session-description-bold"
        >
          Fett
        </button>
        <button
          type="button"
          data-cmd="italic"
          disabled={disabled}
          onClick={() => runCommand(() => editorRef.current?.chain().focus().toggleItalic().run())}
          className={toolbarButtonClass(false)}
          data-cy="session-description-italic"
        >
          Kursiv
        </button>
        <button
          type="button"
          data-cmd="h2"
          disabled={disabled}
          onClick={() =>
            runCommand(() => editorRef.current?.chain().focus().toggleHeading({ level: 2 }).run())
          }
          className={toolbarButtonClass(false)}
          data-cy="session-description-h2"
        >
          Überschrift
        </button>
        <button
          type="button"
          data-cmd="list"
          disabled={disabled}
          onClick={() =>
            runCommand(() => editorRef.current?.chain().focus().toggleBulletList().run())
          }
          className={toolbarButtonClass(false)}
          data-cy="session-description-list"
        >
          Liste
        </button>
      </div>
      <div ref={hostRef} className="px-1 py-1" />
    </div>
  );
}

export default CourseDescriptionEditor;
