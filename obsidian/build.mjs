import { build } from 'esbuild'
import { cpSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..')
const out = root

const noScriptElements = {
  name: 'no-script-elements',
  setup(b) {
    b.onLoad({ filter: /react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/ }, (args) => {
      const src = readFileSync(args.path, 'utf8')
      const fail = (what) => `(() => { throw new Error("${what} is not supported") })()`
      let out = src.replace(/\b(\w+)\.createElement\("script"\)/g, fail('<script>'))
      out = out.replace('nextResource.innerHTML = "<script>\\x3c/script>";', `${fail('<script>')};`)
      out = out.split('(domElement.innerHTML = key)').join(fail('dangerouslySetInnerHTML'))
      if (/createElement\("script"\)|\.innerHTML\s*=/.test(out)) throw new Error('react-dom 안에 바꾸지 못한 곳이 남았어요')
      return { contents: out, loader: 'js' }
    })
  },
}

await build({
  plugins: [noScriptElements],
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
if (join(here, 'manifest.json') !== join(out, 'manifest.json')) cpSync(join(here, 'manifest.json'), join(out, 'manifest.json'))

const vault = process.argv[2]
if (vault) {
  if (!existsSync(join(vault, '.obsidian'))) throw new Error(`Obsidian 볼트가 아니에요: ${vault}`)
  const dest = join(vault, '.obsidian/plugins/task-crafting')
  mkdirSync(dest, { recursive: true })
  for (const f of ['main.js', 'styles.css', 'manifest.json']) cpSync(join(out, f), join(dest, f))
  console.log(`설치했어요: ${dest}`)
}
