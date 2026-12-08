import katex from 'katex';

// Renders text with LaTeX between $...$ (used by original past JEE questions). Plain text passes through unchanged.
export function MathText({ text, as: Tag = 'span', style }: { text: string; as?: 'span' | 'p' | 'div'; style?: React.CSSProperties }) {
  if (!text.includes('$')) return <Tag style={style}>{text}</Tag>;
  const html = text.split(/(\$[^$]+\$)/g).map(part =>
    part.startsWith('$') && part.endsWith('$') && part.length > 2
      ? katex.renderToString(part.slice(1, -1), { throwOnError: false, output: 'html' })
      : part.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!),
  ).join('');
  return <Tag style={style} dangerouslySetInnerHTML={{ __html: html }} />;
}

// "asked:JEE Main 2026, 22 Jan, evening shift" tag -> label shown above an original past question.
export const askedIn = (tags?: string[] | null) => tags?.find(t => t.startsWith('asked:'))?.slice(6);
