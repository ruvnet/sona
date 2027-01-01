// Local, offline conversion of a SOMA body record into a research handoff.
import {readFile,stat,writeFile} from 'node:fs/promises'
import {fasciaInput} from '../../dist/mirror/fit.js'
const [infile,outfile]=process.argv.slice(2)
if(!infile||!outfile)throw Error('Usage: node scripts/fascia/prepare.mjs body.json input.json')
if((await stat(infile)).size>48*1024*1024)throw Error('Choose a body record up to 48 MiB.')
const input=fasciaInput(JSON.parse(await readFile(infile,'utf8')))
await writeFile(outfile,JSON.stringify(input),{flag:'wx',mode:0o600})
console.log('Prepared 36 raw coefficients and full rig parameters. No FASCIA inference performed.')
