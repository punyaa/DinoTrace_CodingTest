import { pool } from './db/client.js'
import { WORKSPACES } from './auth.js'

async function main() {
  for (const workspace of WORKSPACES) {
    await pool.query('INSERT INTO workspaces (id, name) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING', [
      workspace.id,
      workspace.name,
    ])
  }
  console.log(`seeded ${WORKSPACES.length} workspaces`)
  await pool.end()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
