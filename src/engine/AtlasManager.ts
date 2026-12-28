import { signs } from '../stages/ch03_patterns.json'
import { stageWindow, type Chapter, type Track } from './ChartLinter'
import { publicUrl } from '../publicUrl'

type Frame = { x: number; y: number; w: number; h: number; ms: number }
type Sprite = { image: ImageBitmap; frames: Frame[] }
type Backdrop=Chapter|'sunset'|'night'|'chapel'
const rooms={
  ch01:['ch01','chapel','coffin','ch01-debut'], ch02:['ch02','ch02-shrine'],
  ch04:['ch04','ch04-review'], ch06:['ch06','ch06-mocap'],
  ch07:['ch07','rakoko-turret','kimong-scv'],
  ch05:['ch05','mask','mask-clap','ch05-interview'],
  ch03:['ch03','sunset','night','ch03-presenter','zodiac-kimong'],
  sebae:['sebae','ch08-sebae'],
  bongpang:['bongpang','hamma'],ch10:['ch10','ch10-quiz'],ch11:['ch11','ch11-karaoke'],
  signoff:['signoff','kimong-suit','ch12-signoff']
} as const
type Extra=(typeof rooms)[keyof typeof rooms][number] | 'fever-live'
const actors={
  'ch01-debut':['wait','flinch','cover_face','greet'],
  'ch02-shrine':['lower'],
  'ch06-mocap':['ready','walk_l','walk_r','stumble','done','npose','npose_flustered'],
  'ch04-review':['read','squint','nod','smile'],
  'ch05-interview':['polite_greet','sunbeam_shield','suspicious','counter_point'],
  'ch03-presenter':['idle','west_present','east_pointer','train_call','miss_flustered'],
  'ch08-sebae':['stand','hands_together','kneel_down','kneel_ready','deep_bow','rise_kneel','tired','miss'],
  hamma:['idle','pack','miss','cheer','shock'],
  'ch10-quiz':['focus','present_ox','buzzer_press','launcher_click','face_cover'],
  'ch11-karaoke':['sit_neutral','bounce_squash','bounce_up','high_note_vibrato','wobble_miss'],
  'ch12-signoff':['desk_listen','stamp_reject','flustered_kiss','closeup_wave','group_wave'],
  'fever-live':['fever_mic']
}
type Sheet=keyof typeof actors|'zodiac-kimong'|'rakoko-turret'|'kimong-scv'|'kimong-suit'
const isWebpSheet=(name:string)=>name==='zodiac-kimong'||Object.hasOwn(actors,name)
export function isPerformer(name:string) {
  const prefix=name.slice(0,name.indexOf('/'))
  return prefix==='rakoko'||prefix==='commander'||Object.hasOwn(actors,prefix)
}
const isSheet=(key:Extra):key is Sheet=>key in required
const files:Record<Exclude<Extra,Sheet>,string>={
  chapel:'bg-ch01-chapel.webp',coffin:'ch01-coffin.webp',
  ch01:'bg_ch01_onair.jpg',ch02:'bg_ch02_occult.webp',ch04:'bg_ch04_fieldnote.jpg',
  ch06:'bg_ch06_mocap.jpg',ch07:'bg_ch07_field.jpg',
  ch05:'bg-ch05.webp',mask:'kimong-mask.png','mask-clap':'kimong-mask-clap.png',
  ch03:'bg-ch03.webp',sunset:'bg-ch03-sunset.webp',night:'bg-ch03-night.webp',sebae:'bg-sebae.webp',
  bongpang:'bg-bongpang.webp',ch10:'bg-ch10.webp',ch11:'bg-ch11.webp',signoff:'bg-ch12.webp'
}

const required:Record<string,string[]>={
  ...actors,
  'zodiac-kimong':signs.flatMap(sign=>
    ['idle','west_cheer','east_slump',...(['dragon','tiger'].includes(sign)?['jump','land']:[])].map(pose=>sign+'_'+pose)),
  'kimong-suit':['ask','kiss','cheer','shock'],
  'kimong-expr':['expr/petitioner','expr/idle_sparkle','expr/sun_mask'],
  kimong:['glare','splat','barely','peek','hd-success'],
  'rakoko-turret':['commander/focus','commander/alert','commander/victory'],
  'kimong-scv':['scv/hero_mine']
}

async function bitmap(file: string) {
  const res = await fetch(publicUrl('assets/' + file), { cache: 'no-store' })
  if (!res.ok) throw Error('Missing image ' + file)
  return createImageBitmap(await res.blob())
}

export class AtlasManager {
  private sprites = new Map<string, Sprite>()
  private backgrounds:Partial<Record<Backdrop,ImageBitmap>>={}
  private extra=new Map<Extra,Promise<ImageBitmap>>()
  private atlasKeys=new Map<string,string[]>()
  get hasExtendedPoses() { return this.sprites.has('rakoko/onyx') }

  private async loadAtlas(name: string, current=()=>true) {
    const webp=isWebpSheet(name)
    const path = webp ? name : 'atlases/' + name + '-atlas'
    const [image, json] = await Promise.all([
      bitmap(path + (webp?'.webp':'.png')),
      fetch(publicUrl('assets/' + path + '.json'), { cache: 'no-store' })
    ])
    try {
      if (!json.ok) throw Error('Missing atlas meta ' + name)
      const meta: { size: number; padding: number; frames: Record<string, Frame[]> } = await json.json()
      if (meta.size>4096 || meta.size !== image.width || meta.size !== image.height || meta.padding !== 4)
        throw Error('Invalid atlas layout ' + name)
      for(const key of required[name]??[])
        if(!meta.frames[key]?.length) throw Error('Missing sprite '+name+'/'+key)
      // A track switch can supersede a decode or a pending metadata read.
      if(current()) {
        const keys:string[]=[]
        for (const [key, frames] of Object.entries(meta.frames)) {
          const id=key.includes('/')?key:name + '/' + key
          keys.push(id)
          this.sprites.set(id,{image,frames})
        }
        this.atlasKeys.set(name,keys)
      }
      return image
    } catch(error) {
      image.close()
      throw error
    }
  }
  async warm() {
    // Only the shared cast persists across selections.
    await Promise.all(['kimong','rakoko','kimong-expr'].map(name=>this.loadAtlas(name)))
  }
  private retain(needed:readonly Extra[]) {
    for(const [key,pending] of this.extra) {
      if(needed.includes(key)) continue
      this.extra.delete(key)
      if(isSheet(key)) {
        for(const id of this.atlasKeys.get(key)??[]) this.sprites.delete(id)
        this.atlasKeys.delete(key)
      } else if(key==='mask'||key==='mask-clap'||key==='coffin') this.sprites.delete(key==='coffin'?'props/coffin':'kimong/'+key)
      else delete this.backgrounds[key]
      void pending.then(img=>img.close(),()=>{})
    }
  }
  release() {this.retain([])}

  async prepare(track:Track,index=0) {
    // FINAL's second booth visit is the concert. Only the backdrop is
    // shared with debut, so don't decode the chapel, coffin and coat again.
    const needed=stageWindow(track,index).flatMap<Extra>(id=>
      track==='final-remix' && index>0 && id==='ch01' ? ['ch01','fever-live'] : rooms[id])
    if(track==='remix-1') needed.push('fever-live')
    this.retain(needed)
    await Promise.all(needed.map(async key=>{
      const sheet=isSheet(key)
      const pending:Promise<ImageBitmap>=this.extra.get(key)??(sheet
        ?this.loadAtlas(key,()=>this.extra.get(key)===pending):bitmap(files[key]))
      this.extra.set(key,pending)
      try {
        const image=await pending
        if(this.extra.get(key)!==pending || sheet) return
        if(key==='mask'||key==='mask-clap'||key==='coffin')
          this.sprites.set(key==='coffin'?'props/coffin':'kimong/'+key,{image,frames:[{x:0,y:0,w:image.width,h:image.height,ms:120}]})
        else this.backgrounds[key]=image
      } catch(error) {
        if(this.extra.get(key)===pending) this.extra.delete(key)
        throw error
      }
    }))
  }
  background(ctx: CanvasRenderingContext2D, id: Backdrop) {
    ctx.drawImage(this.backgrounds[id]!, 0, 0, 1280, 720)
  }
  draw(ctx: CanvasRenderingContext2D, name: string, x: number, bottom: number, h: number, index = 0,
       scaleX = 1, scaleY = 1, flip = false, tilt = 0) {
    const sprite = this.sprites.get(name)!
    const frame = sprite.frames[Math.abs(index) % sprite.frames.length]
    const width = frame.w / frame.h * h
    ctx.save()
    ctx.translate(x, bottom)
    if (tilt) ctx.rotate(tilt)
    // Even legacy scene calls must preserve Rakoko's asymmetric hair and eyes.
    ctx.scale(flip && !isPerformer(name) ? -scaleX : scaleX, scaleY)
    ctx.drawImage(sprite.image, frame.x, frame.y, frame.w, frame.h, -width/2, -h, width, h)
    ctx.restore()
  }
}
