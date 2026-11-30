// Obsidian 커뮤니티 자동 검토와 같은 규칙으로 플러그인 코드를 검사한다: npx eslint -c eslint.obsidian.config.mjs src obsidian
import { defineConfig } from 'eslint/config'
import obsidianmd from 'eslint-plugin-obsidianmd'

export default defineConfig([
  { ignores: ['dist', 'dist-obsidian', 'node_modules', '*.js', '*.mjs', 'obsidian/build.mjs'] },
  ...obsidianmd.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parserOptions: { project: ['./tsconfig.obsidian.json'], tsconfigRootDir: import.meta.dirname },
    },
  },
])
