// Next copies loaded env files into standalone output separately from tracing.
// Runtime secrets belong in the deployment environment, never an image artifact.
import { readdir, unlink } from 'node:fs/promises'
import path from 'node:path'
const directory = '.next/standalone'
for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && (entry.name === '.env' || entry.name.startsWith('.env.'))) await unlink(path.join(directory, entry.name))
}
