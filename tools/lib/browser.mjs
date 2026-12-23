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
