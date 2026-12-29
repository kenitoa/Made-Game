import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { defineConfig } from 'vite'

// Keep unused artwork and source files out of the playable build.
export default defineConfig({
  build: { copyPublicDir: false },
  plugins: [{
    name: 'astranoid-game-assets',
    apply: 'build',
    async writeBundle({dir}) {
      await mkdir(dir+'/art', {recursive:true})
      for (const file of await readdir('public/art')) {
        if (file==='eva.webp' || !/\.(webp|png|woff2)$|^OFL\.txt$/.test(file)) continue
        await copyFile('public/art/'+file, dir+'/art/'+file)
      }
    }
  }]
})
