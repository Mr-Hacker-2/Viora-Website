const writingAction = /^\s*(?:(?:please|can you|could you|would you|will you|help me|i need you to|i'd like you to)\s+)*(?:write|draft|compose|create|generate|prepare|produce|make|revise|edit|expand|shorten|polish|turn)\b/i;
/* "I want an essay…", "give me a paragraph…", "essay about…": asking for the piece without saying "write". */
const writingWanted = /^\s*(?:(?:please|hey|ok|okay)[,\s]+)*(?:(?:i\s+(?:want|need)|i['’]d\s+like|(?:can|could|may)\s+(?:i|you)\s+(?:have|get|give\s+me)|give\s+me|get\s+me|send\s+me)\s+)(?:(?:a|an|the|my|some|one)\s+)?(?:[\w-]+[\s-]+){0,3}?(?:essay|paragraph|report|email|letter|story|poem|speech|article|blog post|cover letter|caption|bio)s?\b(?!\s+(?:topic|idea|tip|outline|format|structure|example|help|feedback|prompt)s?\b)/i;
const writingBare = /^\s*(?:an?\s+)?(?:essay|paragraph|speech|poem|story)\s+(?:about|on)\b/i;
const writingArtifact = /\b(?:essay|paragraphs?|research report|report|professional email|email|letter|message|school assignment|assignment|introduction|conclusion|story|poem|speech|article|blog post|cover letter|proposal|abstract|analysis|guide|outline|summary|script|caption|bio)\b/i;

export function isWritingRequest(value) {
  const text = String(value || '').trim();
  if (!text) return false;
  return (writingAction.test(text) && writingArtifact.test(text))
    || writingWanted.test(text)
    || writingBare.test(text)
    || /^\s*(?:(?:please|can you|could you|would you|help me)\s+)*write\s+about\b/i.test(text)
    || /^\s*(?:tell me|make up)\s+(?:a|an)\s+story\b/i.test(text);
}

export function writingPresentation(value) {
  const content = String(value || '');
  const lines = content.split('\n');
  let first = 0;
  while (first < lines.length && !lines[first].trim()) first++;
  const heading = lines[first]?.match(/^ {0,3}#{1,2}\s+(.+?)\s*#*\s*$/);
  if (!heading) return { title: '', body: content };
  lines.splice(first, 1);
  while (first < lines.length && !lines[first].trim()) lines.splice(first, 1);
  return { title: heading[1].trim(), body: lines.join('\n') };
}

export function writingWordCount(value) {
  return (String(value || '').match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu) || []).length;
}

export const WRITING_GUIDANCE = 'When asked to create or revise a writing artifact, return the complete finished artifact, not commentary about how to write it. Use clear, well-organized Markdown paragraphs and headings; include a concise # title when appropriate. Keep the requested length, audience, tone, and format. For revisions, preserve the draft’s meaning and any valid citations unless asked otherwise. Never invent sources or citations; cite only sources provided in this request.';

/* For everything that is not a full draft: put copy-and-paste text in a block, which the chat shows with a Copy button. */
export const COPY_GUIDANCE = 'When you give text the user is meant to copy and paste (a prompt, command, template, message, caption or reply), put only that text inside a fenced code block, using ```text for ordinary writing. Do not use a block for normal explanations.';
