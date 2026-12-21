// "다른 AI로 열기" 목록과 주소 만들기.
// 주소 규칙은 prompts.chat(src/lib/run-platforms.ts, MIT License, Copyright (c) 2022-present Fatih Kadir Akin and contributors)을 참고해 한국 사용자에 맞게 고침.

export type Run = { id: string; name: string; url: string; q?: (enc: string) => string; group: 'chat' | 'kr' | 'code' };

// q가 있으면 프롬프트를 주소에 담아 바로 채워 열고, 없으면 복사한 뒤 사이트만 엶
export const RUNS: Run[] = [
  { id: 'aimode', name: 'Google AI 모드', url: 'https://www.google.com/ai', q: (e) => `https://www.google.com/search?udm=50&q=${e}`, group: 'chat' },
  { id: 'gemini', name: 'Gemini', url: 'https://gemini.google.com/app', group: 'chat' },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai', q: (e) => `https://www.perplexity.ai/search?q=${e}`, group: 'chat' },
  { id: 'grok', name: 'Grok', url: 'https://grok.com', q: (e) => `https://grok.com/chat?reasoningMode=none&q=${e}`, group: 'chat' },
  { id: 'mistral', name: 'Le Chat', url: 'https://chat.mistral.ai', q: (e) => `https://chat.mistral.ai/chat?q=${e}`, group: 'chat' },
  { id: 'copilot', name: 'Microsoft Copilot', url: 'https://copilot.microsoft.com', group: 'chat' },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com', group: 'chat' },
  { id: 'wrtn', name: '뤼튼', url: 'https://wrtn.ai', q: (e) => `https://wrtn.ai/?q=${e}`, group: 'kr' },
  { id: 'claude-code', name: 'Claude Code', url: 'https://claude.ai/code', group: 'code' },
  { id: 'codex', name: 'Codex', url: 'https://chatgpt.com/codex', group: 'code' },
  { id: 'cursor', name: 'Cursor', url: 'cursor://anysphere.cursor-deeplink/prompt', q: (e) => `cursor://anysphere.cursor-deeplink/prompt?text=${e}`, group: 'code' },
  { id: 'vscode', name: 'VS Code', url: 'vscode://GitHub.Copilot-Chat/chat', q: (e) => `vscode://GitHub.Copilot-Chat/chat?prompt=${e}`, group: 'code' },
];

const MAX = 7000; // 대부분 서비스가 견디는 주소 길이

export function runUrl(r: Run, p: string) {
  const e = encodeURIComponent(p);
  return r.q && e.length <= MAX ? { href: r.q(e), filled: true } : { href: r.url, filled: false };
}
