// 흐름 Obsidian 플러그인 빌드: main.js, styles.css, manifest.json을 dist-obsidian/에 만든다.
// node obsidian/build.mjs [설치할 볼트 경로]
import { build } from 'esbuild'
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const out = join(root, 'dist-obsidian')
mkdirSync(out, { recursive: true })

await build({
  entryPoints: [join(here, 'main.tsx')],
  bundle: true,
  outfile: join(out, 'main.js'),
  format: 'cjs',
  platform: 'browser',
  target: 'es2020',
  jsx: 'automatic',
  minify: true,
  sourcemap: false,
  external: ['obsidian', 'electron', '@codemirror/*', '@lezer/*'],
  alias: { '@': join(root, 'src') },
  define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.PROD': 'true' },
  logLevel: 'info',
})

writeFileSync(join(out, 'styles.css'), readFileSync(join(root, 'src/styles/flow.css'), 'utf8'))
cpSync(join(here, 'manifest.json'), join(out, 'manifest.json'))

const vault = process.argv[2]
if (vault) {
  if (!existsSync(join(vault, '.obsidian'))) throw new Error(`Obsidian 볼트가 아니에요: ${vault}`)
  const dest = join(vault, '.obsidian/plugins/task-crafting')
  mkdirSync(dest, { recursive: true })
  for (const f of ['main.js', 'styles.css', 'manifest.json']) cpSync(join(out, f), join(dest, f))
  console.log(`설치했어요: ${dest}`)
}
