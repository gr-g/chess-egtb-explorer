import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { build, context } from 'esbuild';

const entries = { main: 'src/main.ts', style: 'css/style.css' };
const notices = {
  'Frontend.txt': 'LICENSE',
  'Chessground.txt': 'node_modules/@lichess-org/chessground/LICENSE',
  'chessops.txt': 'node_modules/chessops/LICENSE.txt',
  'snabbdom.txt': 'node_modules/snabbdom/LICENSE',
  'badrap-result.txt': 'node_modules/@badrap/result/LICENSE',
};

async function copyStaticFiles(outputs) {
  const source = 'https://github.com/gr-g/chess-egtb-explorer';
  const sha = process.env.GITHUB_SHA ?? '';
  let html = await readFile('index.html', 'utf8');
  if (outputs) {
    for (const [name, entry] of Object.entries(entries)) {
      const ext = name === 'main' ? 'js' : 'css';
      const output = Object.entries(outputs).find(
        ([path, info]) => info.entryPoint === entry && path.endsWith(`.${ext}`),
      );
      if (!output) throw new Error(`No bundle generated for ${entry}`);
      html = html.replace(`./${name}.min.${ext}`, `./${basename(output[0])}`);
    }
  }
  if (/^[0-9a-f]{40}$/.test(sha)) {
    html = html.replace(`${source}\"`, `${source}/tree/${sha}\"`);
  }
  await mkdir('dist/licenses', { recursive: true });
  await Promise.all([
    writeFile('dist/index.html', html),
    copyFile('THIRD_PARTY.md', 'dist/THIRD_PARTY.md'),
    ...Object.entries(notices).map(([name, path]) =>
      copyFile(path, `dist/licenses/${name}`),
    ),
  ]);
}

const options = {
  entryPoints: entries,
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
};
const [, , flag] = process.argv;

if (flag === '--watch') {
  const watcher = await context({ ...options, entryNames: '[name].min' });
  await watcher.watch();
  await copyStaticFiles();
} else if (!flag) {
  const { metafile } = await build({
    ...options,
    entryNames: '[name]-[hash].min',
    metafile: true,
  });
  await copyStaticFiles(metafile.outputs);
} else {
  throw new Error('Usage: node scripts/build.mjs [--watch]');
}
