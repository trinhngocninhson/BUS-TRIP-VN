import type { UpdateState } from '../../../Shared/desktop.d.ts';
/** Start-up journal. Every step goes to the console with the "[boot]" mark, which the desktop app copies to app.log.
 *  If start-up stops making progress, the loading screen says where and offers a way out instead of waiting forever. */
const t0 = performance.now(), LIMIT = 25e3; let last = 'mở trang', done = false, timer: ReturnType<typeof setTimeout> | undefined;
const at = (): string => `${((performance.now() - t0) / 1000).toFixed(2)}s`;
export function bootStep(name: string): void { if (done) return; last = name; console.info(`[boot] ${at()} ${name}`); clearTimeout(timer); timer = setTimeout(() => bootFail(`đứng quá ${LIMIT / 1000} giây sau bước "${name}"`), LIMIT); }
/** The world loader takes over from here: it has its own progress and error handling. */
export function bootHandover(): void { bootStep('nhận dữ liệu chuyến đi, bắt đầu dựng cảnh'); done = true; clearTimeout(timer); document.getElementById('l-fail')?.remove(); }
export const bootReady = (ok: boolean): void => console.info(`[boot] ${at()} ${ok ? 'vào game' : 'dựng cảnh thất bại'}`);
export function bootFail(why: string): void {
  if (done) return; clearTimeout(timer); console.error(`[boot] ${at()} LỖI: ${why} (bước cuối: ${last})`); if (document.getElementById('l-fail')) return;
  document.getElementById('l-text')!.textContent = 'Game chưa khởi động được'; document.getElementById('l-ind')!.style.visibility = 'hidden'; document.getElementById('l-err')!.textContent = `Lý do: ${why}. Đã ghi vào nhật ký app.log.`;
  const box = document.createElement('div'), add = (label: string, run: (b: HTMLButtonElement) => void): void => { const b = document.createElement('button'); b.textContent = label; b.onclick = () => run(b); box.append(b); }, d = window.desktop; box.id = 'l-fail';
  add('Thử lại', () => location.reload());
  if (d) {
    add('Bảng điều khiển', () => d.openAdmin());
    add('Kiểm tra cập nhật', (b) => { // works without the game menu, so a broken release can still be replaced
      const show = (u: UpdateState): void => { b.disabled = u.state === 'checking' || u.state === 'downloading'; b.textContent = { idle: 'Kiểm tra cập nhật', checking: 'Đang kiểm tra…', none: 'Đang dùng bản mới nhất', available: `Tải bản ${u.version ?? 'mới'}`, downloading: `Đang tải ${Math.round(u.percent ?? 0)}%`, ready: 'Cài và khởi động lại', error: u.message ?? 'Lỗi cập nhật, thử lại', unsupported: 'Không hỗ trợ cập nhật' }[u.state]; b.onclick = () => void d.update(u.state === 'available' ? 'download' : u.state === 'ready' ? 'install' : 'check').catch(() => {}); };
      d.onUpdate(show); void d.updateState().then((u) => { show(u); if (u.state === 'idle' || u.state === 'none' || u.state === 'error') void d.update('check').catch(() => {}); });
    });
  }
  document.getElementById('l-err')!.after(box);
}
addEventListener('error', (e) => bootFail(e.message || 'lỗi không rõ')); addEventListener('unhandledrejection', (e) => bootFail(String(e.reason)));
bootStep('chạy mã game');
