// After `expo export`, record which JS bundle this build uses in dist/version.json. The running app
// compares it with its own bundle to notice a newer deploy and reload itself (src/lib/autoUpdate.web.ts).
import { readFileSync, writeFileSync } from 'node:fs'

const html = readFileSync('dist/index.html', 'utf8')
const entry = html.match(/src="([^"]*\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1]
if (!entry) throw new Error('Could not find the app bundle in dist/index.html')
writeFileSync('dist/version.json', JSON.stringify({ entry, builtAt: new Date().toISOString() }) + '\n')
console.log(`version.json -> ${entry}`)
