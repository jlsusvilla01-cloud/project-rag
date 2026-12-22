import { readFile } from 'node:fs/promises'
import { chunkProjects } from './chunk.js'
import { embedDocs } from './models.js'
import { DATA_DIR, openStore } from './store.js'

const chunks = chunkProjects(JSON.parse(await readFile(new URL('../data/projects.json', import.meta.url), 'utf8')))
const store = await openStore(DATA_DIR)
await store.replaceAll(chunks, await embedDocs(chunks.map(c => c.text)))
await store.close()
console.log(`Stored ${chunks.length} passages.`)
