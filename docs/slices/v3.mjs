// Compare to the exact published viewer, without writing files into dist.
import {readFileSync} from 'node:fs'
const source=file=>readFileSync(new URL('../baseline/'+file+'.js',import.meta.url),'utf8')
const moduleURL=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64')
const volumeURL=moduleURL(source('volume'))
export const v3=await import(moduleURL(source('window').replace('./volume.js',volumeURL)))
export const legacy=await import(volumeURL)
