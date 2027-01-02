import { scanScript, type ScanResult } from './adapters/visibleUi.ts';
import type { Settings } from '../../Shared/contracts/index.ts';
const nm = (n: string) => `<span data-e2e="message-owner-name" style="font-weight:bold">${n}</span>`, bd = (t: string) => `<span style="display:inline-flex;font-size:10px;background:#802"><b>${t}</b></span>`;
const row = (inner: string) => `<div data-e2e="chat-message" style="display:flex;width:280px"><img width=24 height=24><div class="w-full break-words" style="flex:1">${inner}</div></div>`;
const stacked = (n: string, badges: string[], t: string) => row(`<div style="display:flex;align-items:center;gap:4px">${nm(n)}${badges.map(bd).join('')}</div><div>${t}</div>`);
/** What the reader must get from a chat row: [situation, page, message]. Layouts as seen on TikTok LIVE and simpler variants. */
export const CHAT_CASES: [string, string, string][] = [
 ['rank', stacked('Dorm studio 32', ['No. 1'], 'LÊN XE'), 'LÊN XE'], ['host', stacked('Sống tích cực', ['Host'], 'Lên xe'), 'Lên xe'], ['club + level + rank', stacked('An', ['CÚC 12', '27', 'No. 3'], 'lên xe nữ 25'), 'lên xe nữ 25'],
 ['text looks like badge', stacked('An', ['No. 2'], 'Top 1'), 'Top 1'], ['number vote', stacked('An', [], '123'), '123'], ['plain', stacked('An', [], 'LÊN XE'), 'LÊN XE'],
 ['long wraps', stacked('An', ['No. 1'], 'xin chào mọi người hôm nay đi đâu vậy cho mình đi với nhé cảm ơn'), 'xin chào mọi người hôm nay đi đâu vậy cho mình đi với nhé cảm ơn'],
 ['emoji image', stacked('An', ['No. 1'], 'LÊN XE <img width=16 height=16> nhé'), 'LÊN XE nhé'],
 ['inline badge', row(`${nm('An')} ${bd('No. 1')} <span>LÊN XE</span>`), 'LÊN XE'], ['inline wraps', row(`${nm('An')} <span>xin chào mọi người hôm nay đi đâu vậy cho mình đi với nhé</span>`), 'xin chào mọi người hôm nay đi đâu vậy cho mình đi với nhé'],
 ['text element', `<div data-e2e="chat-message"><div>${nm('An')}${bd('No. 1')}</div><div data-e2e="chat-message-text">LÊN XE</div></div>`, 'LÊN XE']];
/** Reads every case with the real script in a real page; `run` evaluates a script there. Returns the cases read wrongly. */
export async function checkChatReader(sel: Settings['selectors'], run: (js: string) => Promise<unknown>): Promise<string[]> {
  const scan = scanScript(sel), page = (h: string): Promise<unknown> => run(`document.body.innerHTML = ${JSON.stringify(h)}; 1`), bad: string[] = [];
  await page(stacked('An', [], 'x')); await run(scan); // the first scan only marks history
  for (const [name, html, want] of CHAT_CASES) { await page(html); const r = (await run(scan)) as ScanResult, x = r.rows[0]; if (r.rows.length !== 1 || x?.old || x?.text !== want || !/^(An|Dorm studio 32|Sống tích cực)$/.test(x.name)) bad.push(`${name}: ${x ? `${x.name} | ${x.text}` : 'không đọc được'}`); }
  return bad;
}
