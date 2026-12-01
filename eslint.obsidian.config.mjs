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
