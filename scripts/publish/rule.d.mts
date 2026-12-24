type R = { r: string; ko?: string; about?: string | null; sk?: unknown; checks?: unknown };
export function attackWord(t: string): string;
export function blocks(r: R, open?: boolean, hold?: string[]): string[];
export function reasons(r: R, hold?: string[]): string[];
export function repoNow(repo: string, token?: string): Promise<string>;
