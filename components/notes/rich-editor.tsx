"use client";

import * as React from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import {
  Bold,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";

const SAFE_URL = /^(https?:\/\/|mailto:)/i;

export function RichEditor({
  value,
  onChange,
  editable = true,
  placeholder = "Write something…",
  className,
  minHeight = 160,
}: {
  value: string;
  onChange?: (html: string) => void;
  editable?: boolean;
  placeholder?: string;
  className?: string;
  minHeight?: number;
}) {
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const editor = useEditor({
    immediatelyRender: false,
    editable,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      Link.configure({
        openOnClick: !editable,
        autolink: true,
        protocols: ["http", "https", "mailto"],
        validate: (href) => SAFE_URL.test(href),
        HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
      }),
      Placeholder.configure({ placeholder }),
    ],
    content: value,
    editorProps: {
      attributes: {
        class: cn("prose-note px-3 py-2 focus:outline-none", !editable && "px-0"),
        style: editable ? `min-height:${minHeight}px` : "",
      },
    },
    onUpdate: ({ editor }) => onChangeRef.current?.(editor.getHTML()),
  });

  // keep external value in sync (e.g. switching to another note)
  React.useEffect(() => {
    if (!editor) return;
    if (value !== editor.getHTML() && !editor.isFocused) editor.commands.setContent(value || "", false);
  }, [value, editor]);

  React.useEffect(() => {
    editor?.setEditable(editable);
  }, [editable, editor]);

  if (!editable) return <EditorContent editor={editor} className={className} />;

  return (
    <div className={cn("rounded-md border border-input bg-background shadow-sm focus-within:ring-2 focus-within:ring-ring/40", className)}>
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

function Toolbar({ editor }: { editor: Editor | null }) {
  if (!editor) return <div className="h-9 border-b" />;
  const btn = (active: boolean, onClick: () => void, icon: React.ReactNode, label: string) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition hover:bg-accent hover:text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5",
        active && "bg-accent text-foreground",
      )}
    >
      {icon}
    </button>
  );
  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL (https://…)", prev ?? "https://");
    if (url === null) return;
    if (url === "" || url === "https://") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!SAFE_URL.test(url)) {
      window.alert("Only http(s) and mailto links are allowed.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };
  return (
    <div className="flex flex-wrap items-center gap-0.5 border-b px-1.5 py-1">
      {btn(editor.isActive("bold"), () => editor.chain().focus().toggleBold().run(), <Bold />, "Bold")}
      {btn(editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run(), <Italic />, "Italic")}
      {btn(editor.isActive("strike"), () => editor.chain().focus().toggleStrike().run(), <Strikethrough />, "Strikethrough")}
      <span className="mx-1 h-4 w-px bg-border" />
      {btn(editor.isActive("heading", { level: 2 }), () => editor.chain().focus().toggleHeading({ level: 2 }).run(), <Heading2 />, "Heading")}
      {btn(editor.isActive("heading", { level: 3 }), () => editor.chain().focus().toggleHeading({ level: 3 }).run(), <Heading3 />, "Subheading")}
      {btn(editor.isActive("bulletList"), () => editor.chain().focus().toggleBulletList().run(), <List />, "Bullet list")}
      {btn(editor.isActive("orderedList"), () => editor.chain().focus().toggleOrderedList().run(), <ListOrdered />, "Numbered list")}
      {btn(editor.isActive("blockquote"), () => editor.chain().focus().toggleBlockquote().run(), <Quote />, "Quote")}
      {btn(editor.isActive("code"), () => editor.chain().focus().toggleCode().run(), <Code />, "Inline code")}
      {btn(false, () => editor.chain().focus().setHorizontalRule().run(), <Minus />, "Divider")}
      {btn(editor.isActive("link"), setLink, <LinkIcon />, "Link")}
      <span className="mx-1 h-4 w-px bg-border" />
      {btn(false, () => editor.chain().focus().undo().run(), <Undo2 />, "Undo")}
      {btn(false, () => editor.chain().focus().redo().run(), <Redo2 />, "Redo")}
    </div>
  );
}
