/**
 * Battery-drain diagnostics: one `[power]` line per lifecycle event, written to
 * SuperDashboard_log.txt (only while Settings → Diagnostics → Debug log is on).
 *
 * Sampled ONLY at events that happen anyway (plugin load, dashboard open/close,
 * the moment the last background job ends): never on a timer, so the probe
 * cannot itself keep the device awake. Each line gives the absolute state and
 * the delta since the previous line:
 *
 *   [power] 12-07 10:06:26 close bat=83% q=2310mAh 3.98V 24.1C cpu=41.2s
 *           | since open 7.9s: awake 100% cpu+6.1s calls+812 (listDir+455) q-0.4mAh
 *           | still running: toc:autoRefresh
 *
 * How to read it:
 *  - an idle stretch (close → next open) with `awake` near 0% and `cpu+` near 0
 *    means SuperDashboard let the device sleep: the drain is elsewhere;
 *  - `awake` high while `cpu+` stays low → something else (not our JS) keeps the
 *    device awake while the bubble is up;
 *  - `cpu+` large during an idle stretch → our process burned CPU in background;
 *  - `close → idle` lines measure the work that outlives the dashboard view.
 * Counts and timings only: no file names (same privacy rule as the rest of the log).
 */
import {NativeModules} from 'react-native';

import {callCounts, runningSpans, setIdleHook} from './perf';

const {DashboardNative} = NativeModules;

interface Sample {
  tag: string;
  elapsed: number;
  uptime: number;
  cpu: number;
  level: number;
  charging: boolean;
  chargeUah: number;
  voltage: number;
  temp: number;
  calls: number;
  listDir: number;
}

let prev: Sample | null = null;
let visible = false;
let pendingIdle = false; // a close happened while work was still running

const p2 = (n: number) => String(n).padStart(2, '0');
function stamp(): string {
  const t = new Date();
  return `${p2(t.getMonth() + 1)}-${p2(t.getDate())} ${p2(t.getHours())}:${p2(t.getMinutes())}:${p2(t.getSeconds())}`;
}

function dur(ms: number): string {
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}min`;
  return `${(ms / 3600000).toFixed(2)}h`;
}

/** Take a sample and log it with its delta from the previous one. */
export async function powerSample(tag: string, extra = ''): Promise<void> {
  let s: any;
  try {
    s = await DashboardNative?.getPowerStats?.();
  } catch {
    return;
  }
  if (!s) return;
  const cur: Sample = {
    tag,
    elapsed: s.elapsed,
    uptime: s.uptime,
    cpu: s.cpu,
    level: s.level,
    charging: !!s.charging,
    chargeUah: s.chargeUah,
    voltage: s.voltage,
    temp: s.temp,
    calls: callCounts.total,
    listDir: callCounts.listDir,
  };
  let line =
    `[power] ${stamp()} ${tag} bat=${cur.level}%${cur.charging ? ' CHARGING' : ''}` +
    (cur.chargeUah > 0 ? ` q=${Math.round(cur.chargeUah / 1000)}mAh` : '') +
    (cur.voltage > 0 ? ` ${(cur.voltage / 1000).toFixed(2)}V` : '') +
    (cur.temp > 0 ? ` ${(cur.temp / 10).toFixed(1)}C` : '') +
    ` cpu=${(cur.cpu / 1000).toFixed(1)}s`;
  if (prev) {
    const dWall = cur.elapsed - prev.elapsed;
    const dAwake = cur.uptime - prev.uptime;
    const dCpu = cur.cpu - prev.cpu;
    if (dCpu < 0 || dWall < 0) {
      line += ' | process restarted since last sample';
    } else {
      const awakePct = dWall > 0 ? Math.min(100, Math.round((dAwake / dWall) * 100)) : 0;
      line +=
        ` | since ${prev.tag} ${dur(dWall)}: awake ${awakePct}% (${dur(dAwake)})` +
        ` cpu+${(dCpu / 1000).toFixed(1)}s` +
        ` calls+${cur.calls - prev.calls} (listDir+${cur.listDir - prev.listDir})` +
        (cur.level >= 0 && prev.level >= 0 ? ` bat${cur.level - prev.level >= 0 ? '+' : ''}${cur.level - prev.level}%` : '') +
        (cur.chargeUah > 0 && prev.chargeUah > 0 ? ` q${cur.chargeUah >= prev.chargeUah ? '+' : ''}${((cur.chargeUah - prev.chargeUah) / 1000).toFixed(1)}mAh` : '');
    }
  }
  if (extra) line += ` | ${extra}`;
  prev = cur;
  DashboardNative?.appendLog?.(line).catch(() => {});
}

/** The dashboard view came on screen / left the screen (AppState). */
export function powerViewChange(active: boolean): void {
  visible = active;
  if (active) {
    pendingIdle = false;
    void powerSample('open');
    return;
  }
  const still = runningSpans();
  pendingIdle = still.length > 0;
  void powerSample('close', still.length ? `still running: ${still.join(', ')}` : 'nothing running');
}

// The last background span ended after the view closed → log what that tail cost.
setIdleHook(() => {
  if (visible || !pendingIdle) return;
  pendingIdle = false;
  void powerSample('idle', 'background work finished');
});
