import { createRequire } from 'node:module'
import { mkdir,copyFile,readdir } from 'node:fs/promises'
import path from 'node:path'
const require=createRequire(import.meta.url),root=path.resolve(import.meta.dirname,'..')
const out=path.join(root,'public/ocr/pick-reader-v1')
const reader=path.dirname(require.resolve('tesseract.js/package.json'))
const core=path.dirname(require.resolve('tesseract.js-core/package.json'))
const language=path.dirname(require.resolve('@tesseract.js-data/eng/package.json'))
await mkdir(path.join(out,'core'),{recursive:true})
await mkdir(path.join(out,'lang'),{recursive:true})
await copyFile(path.join(reader,'dist/worker.min.js'),path.join(out,'worker.min.js'))
for(const name of await readdir(core))if(/^tesseract-core(?:-(?:simd|relaxedsimd))?-lstm\.wasm(?:\.js)?$/.test(name))await copyFile(path.join(core,name),path.join(out,'core',name))
await copyFile(path.join(language,'4.0.0/eng.traineddata.gz'),path.join(out,'lang/eng.traineddata.gz'))
await copyFile(path.join(core,'LICENSE'),path.join(out,'LICENSE-tesseract-core'))
await copyFile(path.join(reader,'LICENSE.md'),path.join(out,'LICENSE-tesseract-js'))
console.log('Prepared self-hosted browser pick reader assets.')
