import process from 'node:process'
import { createAudit } from './patches/audit.mjs'
import { composer } from './patches/composer.mjs'
import { connection } from './patches/connection.mjs'
import { integration } from './patches/integration.mjs'
import { workspace } from './patches/workspace.mjs'
import { webCache } from './upstream.mjs'

const output = process.argv[2] ?? webCache
const { patch, changes } = createAudit(output)
connection(patch)
workspace(patch, output)
composer(patch, output)
integration(patch)
console.log('Verified %d T3 Web patches', changes.size)
