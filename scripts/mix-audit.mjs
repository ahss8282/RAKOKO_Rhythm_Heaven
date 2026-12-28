// Render perfect runs with the production AudioMixer in Chromium at 100% volume.
// Bring back stereo PCM only in memory for FFmpeg's independent integrated meter.
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'

const [bundle]=await build({
  configFile:false,logLevel:'error',
  build:{write:false,lib:{entry:'scripts/render-mix.ts',name:'mixQA',formats:['iife']}}
})
const server=await preview({preview:{host:'127.0.0.1',port:4179,strictPort:true,open:false}})
const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'chrome'})
try {
  const page=await browser.newPage()
  await page.goto(server.resolvedUrls.local[0])
  await page.addScriptTag({content:bundle.output[0].code})
  // The reference PCM stays on disk even when preview serves a slim release.
  await page.route('**/audio/final-remix/main.wav', route =>
    route.fulfill({path:'public/audio/final-remix/main.wav'}), {times:1})
  const frames=await page.evaluate(()=>window.mixQA.verifyChunks())
  console.log('FINAL Web Audio matches',frames,'stereo frames across 13 handoffs')
  const levels=[]
  for(const name of ['ch01','ch02','ch04','ch06','ch07','ch05','ch03','sebae','bongpang','ch10','ch11','signoff',
    'm1-transition','remix-1','remix-2','final-remix']) {
    const pcm=await page.evaluate(track=>window.mixQA.render(track),name)
    const args=['-hide_banner','-f','f32le','-ar','48000','-ac','2','-i','pipe:0',
                '-af','loudnorm=I=-14:TP=-1:print_format=json','-f','null','-']
    const {stderr,status}=spawnSync('ffmpeg',args,{input:Buffer.from(pcm,'base64')})
    assert.equal(status,0)
    const data=stderr.toString()
    const {input_i,input_tp}=JSON.parse(data.slice(data.lastIndexOf('{'),data.lastIndexOf('}')+1))
    console.log(name, input_i, 'LUFS-I',input_tp,'dBTP')
    levels.push([+input_i,+input_tp])
  }
  assert.ok(levels.every(([i,tp])=>Math.abs(i+14)<=1 && tp<=-1),'Mix must stay near -14 LUFS-I with 1 dB headroom')
  assert.equal(levels.length,16)
  console.log(levels.length+'/16 PASS',Math.min(...levels.map(x=>x[0])),'to',Math.max(...levels.map(x=>x[0])),'LUFS-I')
} finally {
  await browser.close()
  await server.close()
}
