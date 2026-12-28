import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, type ViteDevServer } from 'vite'
import { expect, it, vi } from 'vitest'
import config, { stageArt } from '../vite.config'

it.each([true,false])('serves first-pack art and late public files with watching=%s',async watching=>{
  const root=mkdtempSync(join(tmpdir(),'part3-vite-'))
  const publish=(file:string)=>copyFileSync('public/'+file,join(root,'public',file))
  const cover='assets/ch-bongpang.webp', cue='audio/cues/cue_bongpang_paper.wav'
  let server:ViteDevServer|undefined
  try {
    writeFileSync(join(root,'index.html'),'<title>SPA fallback</title>')
    mkdirSync(join(root,'public/assets'),{recursive:true})
    mkdirSync(join(root,'public/audio/cues'),{recursive:true})
    // Pack into an empty public directory at exactly the production hook.
    server=await createServer({...config,root,configFile:false,plugins:[stageArt(()=>publish(cover))],
      server:{...config.server,watch:watching?config.server?.watch:null,host:'127.0.0.1',port:0,hmr:false},
      optimizeDeps:{noDiscovery:true}})
    await server.listen()
    const url=server.resolvedUrls!.local[0]
    const check=async (file:string,type:string)=>{
      const res=await fetch(url+file)
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toContain(type)
      expect(Buffer.from(await res.arrayBuffer()).equals(readFileSync('public/'+file))).toBe(true)
    }
    await check(cover,'image/webp')
    // With watching off, reproduce a missed add event deterministically.
    // With it on, also verify Vite subscribes to the public cue directory.
    if(watching) {
      const watcher=server.watcher
      await vi.waitFor(()=>expect(Object.keys(watcher.getWatched())).toContain(join(root,'public/audio/cues')))
    }
    publish('assets/bg-bongpang.webp')
    publish(cue)
    await check('assets/bg-bongpang.webp','image/webp')
    await check(cue,'audio/wav')
  } finally {
    await server?.close()
    rmSync(root,{recursive:true,force:true})
  }
},12000)
