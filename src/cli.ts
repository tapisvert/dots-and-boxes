#!/usr/bin/env node
import { hostMain } from '@tapisvert/tapis';
import { dotsAndBoxes } from './game.ts';

await hostMain(dotsAndBoxes, {
  id: 'dots',
  web: { title: 'Dots and boxes', module: new URL(import.meta.url.endsWith('.ts') ? './web.ts' : './web.js', import.meta.url) },
});
