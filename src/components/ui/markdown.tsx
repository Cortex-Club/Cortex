import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";

// Markdown is rendered through rehype-sanitize (no raw HTML, scripts or event handlers), so member-written
// articles and comments cannot inject markup. Links open in a new tab with rel=noopener.
// Only images uploaded to CORTEX (/media/…) load inline. An outside image would let its host log every reader's IP
// and visit time, so it becomes a plain link the reader can choose to open.
const UPLOADED = /^\/media\/[\w-]+\.(png|jpg|webp|gif)$/;
const schema = {
  ...defaultSchema,
  attributes: { ...defaultSchema.attributes, code: [...(defaultSchema.attributes?.code ?? []), ["className", /^language-[\w-]+$/]] },
};

export function Markdown({ children }: { children: string }) {
  return (
    <div className="prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeSanitize, schema]]}
        components={{
          // The page already has its <h1> (the article title); a "# Heading" in the body becomes an h2.
          h1: ({ children }) => <h2>{children}</h2>,
          a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer nofollow">{children}</a>,
          img: ({ src, alt }) => typeof src === "string" && UPLOADED.test(src)
            ? <img src={src} alt={alt ?? ""} loading="lazy" />
            : src ? <a href={String(src)} target="_blank" rel="noopener noreferrer nofollow">Image: {alt || "external image"} ↗</a> : null,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
