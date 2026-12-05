import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { build, context } from 'esbuild';

const targets = {
  js: {
    entryPoints: ['src/main.ts'],
    outfile: 'dist/main.min.js',
    format: 'esm',
  },
  css: { entryPoints: ['css/style.css'], outfile: 'dist/style.min.css' },
};
const notices = {
  'Frontend.txt': 'LICENSE',
  'Chessground.txt': 'node_modules/@lichess-org/chessground/LICENSE',
  'chessops.txt': 'node_modules/chessops/LICENSE.txt',
  'snabbdom.txt': 'node_modules/snabbdom/LICENSE',
  'badrap-result.txt': 'node_modules/@badrap/result/LICENSE',
};

async function copyStaticFiles() {
  const source = 'https://github.com/gr-g/chess-egtb-explorer';
  const sha = process.env.GITHUB_SHA ?? '';
  const html = await readFile('index.html', 'utf8');
  await mkdir('dist/licenses', { recursive: true });
  await Promise.all([
    writeFile(
      'dist/index.html',
      /^[0-9a-f]{40}$/.test(sha)
        ? html.replace(`${source}\"`, `${source}/tree/${sha}\"`)
        : html,
    ),
    copyFile('THIRD_PARTY.md', 'dist/THIRD_PARTY.md'),
    ...Object.entries(notices).map(([name, path]) =>
      copyFile(path, `dist/licenses/${name}`),
    ),
  ]);
}

const options = { bundle: true, minify: true, target: 'es2022' };
const [, , flag, target] = process.argv;

if (flag === '--watch' && (target === 'js' || target === 'css')) {
  await copyStaticFiles();
  const watcher = await context({ ...options, ...targets[target] });
  await watcher.watch();
} else if (!flag) {
  await Promise.all([
    copyStaticFiles(),
    ...Object.values(targets).map((entry) => build({ ...options, ...entry })),
  ]);
} else {
  throw new Error('Usage: node scripts/build.mjs [--watch js|css]');
}
