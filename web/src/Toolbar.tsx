import { useEditorState, type Editor } from "@tiptap/react";

export function Toolbar({ editor }: { editor: Editor }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: [1, 2, 3].find((level) => e.isActive("heading", { level })) ?? 0,
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      bulletList: e.isActive("bulletList"),
      orderedList: e.isActive("orderedList"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const chain = () => editor.chain().focus();

  const button = (label: string, title: string, onClick: () => void, active?: boolean, disabled = false) => (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      // Keep the text selection while clicking the toolbar.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <select
        aria-label="Text style"
        value={state.block}
        onChange={(e) => {
          const level = Number(e.target.value) as 0 | 1 | 2 | 3;
          if (level === 0) chain().setParagraph().run();
          else chain().setHeading({ level }).run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      {button("B", "Bold (Ctrl/⌘+B)", () => chain().toggleBold().run(), state.bold)}
      {button("I", "Italic (Ctrl/⌘+I)", () => chain().toggleItalic().run(), state.italic)}
      {button("U", "Underline (Ctrl/⌘+U)", () => chain().toggleUnderline().run(), state.underline)}
      {button("• List", "Bulleted list", () => chain().toggleBulletList().run(), state.bulletList)}
      {button("1. List", "Numbered list", () => chain().toggleOrderedList().run(), state.orderedList)}
      {button("↶", "Undo", () => chain().undo().run(), undefined, !state.canUndo)}
      {button("↷", "Redo", () => chain().redo().run(), undefined, !state.canRedo)}
    </div>
  );
}
