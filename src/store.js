import { PGlite } from '@electric-sql/pglite'
import { vector } from '@electric-sql/pglite-pgvector'
import { fileURLToPath } from 'node:url'

export const DATA_DIR = fileURLToPath(new URL('../.pgdata', import.meta.url))

// Embedded Postgres with pgvector: the same SQL runs on a hosted Postgres such as Supabase.
export async function openStore(dir) {
  const db = await PGlite.create(dir, { extensions: { vector } })
  await db.exec('CREATE EXTENSION IF NOT EXISTS vector')

  return {
    async replaceAll(chunks, vectors) {
      if (!chunks.length || chunks.length !== vectors.length) throw new Error('every chunk needs one vector')
      await db.transaction(async tx => {
        await tx.exec(`DROP TABLE IF EXISTS chunks;
          CREATE TABLE chunks (id text PRIMARY KEY, project text NOT NULL, text text NOT NULL, embedding vector(${vectors[0].length}) NOT NULL)`)
        for (const [i, c] of chunks.entries()) {
          await tx.query('INSERT INTO chunks VALUES ($1, $2, $3, $4)', [c.id, c.project, c.text, JSON.stringify(vectors[i])])
        }
      })
    },
    // shortcut: exact scan, no index; add an HNSW index past roughly 10,000 chunks.
    async search(vec, k = 6) {
      const { rows } = await db.query(
        'SELECT id, project, text, 1 - (embedding <=> $1) AS score FROM chunks ORDER BY embedding <=> $1 LIMIT $2', [JSON.stringify(vec), k])
      return rows
    },
    close: () => db.close()
  }
}
