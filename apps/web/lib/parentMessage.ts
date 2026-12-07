// Parent message in the parent's language. Claude rewrites the wording of the template report only;
// every number is checked against the template, and the template is used whenever anything goes wrong.
import Anthropic from '@anthropic-ai/sdk';
import { parentRewritePrompt, sameNumbersOnly, PARENT_LANGS, type ParentLang } from '@edtech/engine';

export const MODEL = 'claude-opus-5-5';
export const aiAvailable = () => !!process.env.ANTHROPIC_API_KEY;
export const isParentLang = (x: string): x is ParentLang => (PARENT_LANGS as readonly string[]).includes(x);

/** The part of the SDK we use, so tests can pass a fake. */
export type Writer = (req: { system: string; user: string }) => Promise<{ text: string | null; model: string }>;

let client: Anthropic | undefined;
const claudeWriter: Writer = async ({ system, user }) => {
  client ??= new Anthropic({ timeout: 30_000, maxRetries: 1 });
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: 'low' },            // short rewrite: low effort is plenty
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',                         // if a safety check declines, the API retries on a suitable model
    system,
    messages: [{ role: 'user', content: user }],
  });
  if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') return { text: null, model: res.model };
  const text = res.content.flatMap(b => (b.type === 'text' ? [b.text] : [])).join('').trim();
  return { text: text || null, model: res.model };
};

export interface ParentMessage { text: string; lang: ParentLang; writer: string; note?: string }

export async function writeParentMessage(template: string, lang: ParentLang, writer: Writer | null = aiAvailable() ? claudeWriter : null): Promise<ParentMessage> {
  if (lang === 'English' && !writer) return { text: template, lang, writer: 'template' };
  if (!writer) return { text: template, lang: 'English', writer: 'template', note: 'Other languages switch on once the Claude API key is added.' };
  try {
    const out = await writer(parentRewritePrompt(template, lang));
    if (!out.text) return { text: template, lang: 'English', writer: 'template', note: 'Could not write it this time, so here is the standard message.' };
    if (!sameNumbersOnly(out.text, template) || out.text.length > 1200)
      return { text: template, lang: 'English', writer: 'template', note: 'The rewrite changed a number, so here is the standard message.' };
    return { text: out.text, lang, writer: out.model };
  } catch (e) {
    console.error('parent message rewrite failed', e instanceof Anthropic.APIError ? `${e.status} ${e.name}` : e);
    return { text: template, lang: 'English', writer: 'template', note: 'Could not reach the writing service, so here is the standard message.' };
  }
}
