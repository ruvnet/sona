// Node worker harness for the unmodified module used in browsers.
import {parentPort} from 'node:worker_threads'
globalThis.self=globalThis
globalThis.fetch=()=>{throw Error('Network access unexpected during inference')}
globalThis.postMessage=data=>parentPort.postMessage(data)
await import('../../dist/mirror/instant/worker.js')
parentPort.on('message',data=>self.onmessage({data}))
