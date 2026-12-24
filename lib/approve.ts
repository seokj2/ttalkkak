// 관리자 화면에서 skill-want 검사를 승인. main 에서 돌아간 skill-want 의 keys 승인만 함
// GH_APPROVE_TOKEN: 이 저장소만 고른 fine-grained 토큰 (Actions 쓰기, Deployments 쓰기). 승인할 수 있는 사람의 것이어야 함
const API = 'https://api.github.com/repos/seokj2/ttalkkak/actions', FLOW = 'skill-want.yml';
type Run = { id: number; status: string; conclusion: string | null; path: string; head_branch: string; event: string };
type Pending = { environment: { id: number; name: string }; current_user_can_approve: boolean };
/** none: 도는 것 없음, busy: 준비 중이거나 검사 중, waiting: 승인 기다림 */
export type RunState = { ready: boolean; state: 'none' | 'busy' | 'waiting'; last?: string; approved?: boolean; error?: string };

const call = (path: string, body?: object) =>
  fetch(API + path, {
    method: body ? 'POST' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(15e3),
    headers: { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'ttalkkak', authorization: `Bearer ${process.env.GH_APPROVE_TOKEN}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
const why = (s: number) => (s === 401 ? '깃허브 열쇠가 틀렸거나 기한이 지났어요' : s === 403 || s === 404 ? '깃허브 열쇠에 권한이 없어요' : `깃허브 오류 ${s}`);

async function look(): Promise<RunState & { run?: Run }> {
  if (!process.env.GH_APPROVE_TOKEN) return { ready: false, state: 'none' };
  const r = await call(`/workflows/${FLOW}/runs?branch=main&per_page=10`);
  if (!r.ok) return { ready: true, state: 'none', error: why(r.status) };
  const runs = (((await r.json()) as { workflow_runs?: Run[] }).workflow_runs || []).filter((x) => x.head_branch === 'main' && x.path.split('@')[0] === '.github/workflows/' + FLOW && ['schedule', 'workflow_dispatch'].includes(x.event));
  const wait = runs.find((x) => x.status === 'waiting');
  if (wait) return { ready: true, state: 'waiting', run: wait };
  return { ready: true, state: runs.some((x) => x.status !== 'completed') ? 'busy' : 'none', last: runs[0]?.conclusion || undefined };
}

const failed = (e: unknown): RunState => { console.error('approve', e); return { ready: true, state: 'none', error: '깃허브에 연결하지 못했어요' }; };

export async function runState(): Promise<RunState> {
  try { const { run: _, ...s } = await look(); return s; } catch (e) { return failed(e); }
}

/** 기다리는 것이 있으면 승인하고, 없으면 start 일 때만 새로 시작 */
export async function approveRun(start: boolean): Promise<RunState> {
  try {
    const { run, ...s } = await look();
    if (!s.ready) return { ...s, error: '깃허브 열쇠가 없어요' };
    if (s.error) return s;
    if (run) {
      const p = await call(`/runs/${run.id}/pending_deployments`);
      if (!p.ok) return { ...s, error: why(p.status) };
      const env = ((await p.json()) as Pending[]).find((x) => x.environment.name === 'keys');
      if (!env) return { ready: true, state: 'busy' }; // 방금 다른 곳에서 승인함
      if (!env.current_user_can_approve) return { ...s, error: '이 깃허브 열쇠의 주인은 승인할 수 없어요' };
      const r = await call(`/runs/${run.id}/pending_deployments`, { environment_ids: [env.environment.id], state: 'approved', comment: '딸깍 관리자 화면에서 승인' });
      return r.ok ? { ready: true, state: 'busy', approved: true } : { ...s, error: why(r.status) };
    }
    if (s.state === 'none' && start) {
      const r = await call(`/workflows/${FLOW}/dispatches`, { ref: 'main' });
      return r.ok ? { ready: true, state: 'busy' } : { ...s, error: why(r.status) };
    }
    return s;
  } catch (e) { return failed(e); }
}
