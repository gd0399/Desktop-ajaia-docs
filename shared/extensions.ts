// The editor schema, shared by the browser and the server so both agree on
// what a valid document is.
import StarterKit from "@tiptap/starter-kit";

export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: false, autolink: true },
  }),
];

export const LIMITS = {
  titleLength: 200,
  contentBytes: 500_000,
  uploadBytes: 1_000_000,
  importTypes: [".txt", ".md", ".docx"],
} as const;
