// 개발용 브라우저 한 개를 띄운다. 소리는 늘 음소거다.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

function findChromium() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM;
  const root = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (!fs.existsSync(root)) return undefined;
  const dir = fs.readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().pop();
  if (!dir) return undefined;
  const stack = [path.join(root, dir)];
  while (stack.length) {
    const d = stack.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory() && e.name === 'MacOS') {
        const f = fs.readdirSync(path.join(d, e.name))[0];
        if (!d.includes('Helper')) return path.join(d, e.name, f);
      } else if (e.isDirectory() && !e.name.endsWith('.framework')) stack.push(path.join(d, e.name));
    }
  }
  return undefined;
}

export async function launch({ headless = true, args = [] } = {}) {
  return chromium.launch({
    executablePath: findChromium(),
    headless,
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--use-angle=metal', ...args],
  });
}

// 사파리와 같은 엔진. 음소거 옵션이 없어서, 스피커로 가는 마지막 연결을 크기 0 으로 바꿔 끼운다
// 받아 둔 브라우저와 도구의 버전이 다르면 PLAYWRIGHT 에 맞는 playwright-core 의 index.mjs 자리를 준다
export async function launchWebkit() { const { webkit } = await import(process.env.PLAYWRIGHT ?? 'playwright-core'); return webkit.launch({ headless: true }); }
export const SILENT = `{ const c = AudioNode.prototype.connect; AudioNode.prototype.connect = function (to, ...a) { if (!(to instanceof AudioDestinationNode)) return c.call(this, to, ...a); const g = this.context.createGain(); g.gain.value = 0; c.call(this, g); return c.call(g, to); }; }`;
