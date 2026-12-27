import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Gives the service worker the list of built files, so the whole app is saved for offline use.
function offlineAppFiles() {
  let outDir
  return {
    name: 'offline-app-files',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir)
    },
    async closeBundle() {
      const listed = await Promise.all(['assets', 'icons'].map(async (folder) =>
        (await readdir(path.join(outDir, folder))).map((file) => `/${folder}/${file}`)))
      const files = listed.flat().sort()
      const workerPath = path.join(outDir, 'service-worker.js')
      const worker = await readFile(workerPath, 'utf8')
      const version = createHash('sha256')
        .update(JSON.stringify(files)).update(await readFile(path.join(outDir, 'index.html'))).update(worker)
        .digest('hex').slice(0, 12)
      const result = worker
        .replace('const VERSION = "development";', `const VERSION = "${version}";`)
        .replace('const APP_FILES = [];', `const APP_FILES = ${JSON.stringify(files)};`)
      if (!result.includes(version) || result.includes('APP_FILES = [];')) throw new Error('The service worker placeholders were not found.')
      await writeFile(workerPath, result)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), offlineAppFiles()],
})
