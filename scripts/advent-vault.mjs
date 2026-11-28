#!/usr/bin/env node
// Advent vault CLI: keygen | build | verify | placeholders.  See advent/VAULT.md.
import {
  DEV_LINK_KEY,
  DEV_SERVER_SECRET,
  newLinkKey,
  newServerSecret,
  buildVault,
  verifyVault,
  makePlaceholders,
} from './advent-vault-lib.mjs';

const USAGE = `Usage:
  node scripts/advent-vault.mjs keygen
  node scripts/advent-vault.mjs build --content <dir> --out public/advent/vault (--key K --secret S | --dev)
  node scripts/advent-vault.mjs verify --out public/advent/vault (--key K --secret S | --dev)
  node scripts/advent-vault.mjs placeholders --out <dir>

Key/secret may also come from ADVENT_LINK_KEY / ADVENT_SERVER_SECRET. --dev uses the fixed
DEV ONLY values (never for real content).`;

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dev') opts.dev = true;
    else if (a.startsWith('--')) {
      const val = argv[++i];
      if (val === undefined || val.startsWith('--')) throw new Error(`${a} needs a value`);
      opts[a.slice(2)] = val;
    } else throw new Error(`unexpected argument: ${a}`);
  }
  return opts;
}

function credentials(opts) {
  if (opts.dev) {
    console.warn('! --dev: using the fixed DEV ONLY key and secret. Do not use for real content.');
    return { key: DEV_LINK_KEY, secret: DEV_SERVER_SECRET };
  }
  const key = opts.key || process.env.ADVENT_LINK_KEY;
  const secret = opts.secret || process.env.ADVENT_SERVER_SECRET;
  if (!key || !secret) throw new Error('need --key and --secret (or ADVENT_LINK_KEY / ADVENT_SERVER_SECRET, or --dev)');
  return { key, secret };
}

function need(opts, name) {
  if (!opts[name]) throw new Error(`--${name} is required`);
  return opts[name];
}

function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '-h' || cmd === '--help') {
    console.log(USAGE);
    return 0;
  }
  const opts = parseArgs(rest);
  switch (cmd) {
    case 'keygen':
      console.log('LINK KEY (goes in the calendar link as  #k=<key>  - give it to families, never store on the server):');
      console.log(newLinkKey());
      console.log('');
      console.log('SERVER SECRET (firebase functions:secrets:set ADVENT_SERVER_SECRET - never share, never commit):');
      console.log(newServerSecret());
      console.log('');
      console.log('Nothing was written to disk. Store both somewhere safe: losing either means rebuilding the vault.');
      return 0;
    case 'build': {
      const { key, secret } = credentials(opts);
      const summary = buildVault({
        contentDir: need(opts, 'content'),
        outDir: need(opts, 'out'),
        key,
        secret,
        log: console.log,
        warn: (m) => console.warn(`warning: ${m}`),
      });
      console.log(`built ${summary.length} day(s) into ${opts.out}`);
      return summary.length ? 0 : 1;
    }
    case 'verify': {
      const { key, secret } = credentials(opts);
      const res = verifyVault({ outDir: need(opts, 'out'), key, secret, log: console.log });
      for (const p of res.problems) console.error(`PROBLEM: ${p}`);
      for (const o of res.orphans) console.warn(`warning: unreferenced file ${o}`);
      console.log(res.ok ? `OK: ${res.days.length} day(s) verified` : 'FAILED');
      return res.ok ? 0 : 1;
    }
    case 'placeholders':
      makePlaceholders({ outDir: need(opts, 'out'), log: console.log });
      return 0;
    default:
      console.error(`unknown command: ${cmd}\n\n${USAGE}`);
      return 2;
  }
}

try {
  process.exitCode = main();
} catch (e) {
  console.error(`error: ${e.message}`);
  process.exitCode = 1;
}
