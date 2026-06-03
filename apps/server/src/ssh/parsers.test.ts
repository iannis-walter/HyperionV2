import { describe, expect, it } from 'vitest';
import {
  buildSample,
  cpuPercent,
  parseDf,
  parseMeminfo,
  parseNetDev,
  parseStatCpu,
  type RawSnapshot,
} from './parsers.js';

const STAT_A = 'cpu  100 0 50 1000 20 0 5 0 0 0\ncpu0 50 0 25 500 10 0 2\nintr 12345';
const STAT_B = 'cpu  200 0 100 1500 30 0 10 0 0 0\ncpu0 100 0 50 750 15 0 5\nintr 23456';
const MEMINFO = 'MemTotal:       16384000 kB\nMemFree:         4000000 kB\nMemAvailable:    8000000 kB\nBuffers: 1 kB';
const DF = 'Filesystem 1024-blocks Used Available Capacity Mounted on\n/dev/sda1 100000000 47000000 53000000 47% /';
const NETDEV =
  'Inter-|   Receive                    |  Transmit\n face |bytes    packets ...\n' +
  '    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0\n' +
  '  eth0: 1000 5 0 0 0 0 0 0 2000 3 0 0 0 0 0 0';

describe('SSH parsers', () => {
  it('parseStatCpu + cpuPercent', () => {
    const a = parseStatCpu(STAT_A);
    const b = parseStatCpu(STAT_B);
    expect(a.idle).toBe(1020); // 1000 + 20
    // dTotal = 1840-1175 = 665 ; dIdle = 1530-1020 = 510 → ~23.3 %
    expect(Math.round(cpuPercent(a, b))).toBe(23);
  });

  it('parseMeminfo', () => {
    const { memTotal, memUsed } = parseMeminfo(MEMINFO);
    expect(memTotal).toBe(16384000 * 1024);
    expect(memUsed).toBe((16384000 - 8000000) * 1024);
  });

  it('parseDf', () => {
    const { diskTotal, diskUsed } = parseDf(DF);
    expect(diskTotal).toBe(100000000 * 1024);
    expect(diskUsed).toBe(47000000 * 1024);
  });

  it('parseNetDev ignore lo', () => {
    expect(parseNetDev(NETDEV)).toEqual({ rx: 1000, tx: 2000 });
  });

  it('buildSample calcule les deltas CPU/réseau entre deux relevés', () => {
    const raw1: RawSnapshot = { stat: STAT_A, meminfo: MEMINFO, df: DF, netdev: NETDEV };
    const netB =
      '    lo: 999 1 0 0 0 0 0 0 999 1 0 0 0 0 0 0\n' +
      '  eth0: 3000 5 0 0 0 0 0 0 6000 3 0 0 0 0 0 0';
    const raw2: RawSnapshot = { stat: STAT_B, meminfo: MEMINFO, df: DF, netdev: netB };

    const first = buildSample('h', null, raw1, 1000);
    expect(first.sample.cpu).toBe(0); // baseline, pas de delta
    const second = buildSample('h', first.state, raw2, 2000); // +1 s
    expect(Math.round(second.sample.cpu)).toBe(23);
    expect(second.sample.netRxBps).toBe(2000); // (3000-1000)/1s
    expect(second.sample.netTxBps).toBe(4000); // (6000-2000)/1s
    expect(second.sample.memTotal).toBe(16384000 * 1024);
  });
});
