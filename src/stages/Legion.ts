import type { AtlasManager } from '../engine/AtlasManager'
import { gold, spark, tau, text, type Context } from './Drawing'

export const seats=['sparkle','blank','idle','sleepy','grin','idle','sparkle','sleepy','grin','blank'] as const

// Studio seats use all five expressions, from left to right.
export const studioSeats=[0,3,1,4,2] as const
export function spectator(c:Context,atlas:AtlasManager,i:number,b:number,x:number,y:number,h:number,
                          flip:boolean,studio:boolean,tilt=0,flinch=0) {
  const style=seats[i], phase=b*tau+i*.95
  const sleepy=style==='sleepy', quiet=style==='blank'
  const nod=sleepy?(1-Math.cos(b*Math.PI))*.5:0
  const bob=5*(quiet?.4:1)*Math.cos(phase)
  const angle=tilt+(quiet?.08*Math.sin(b*tau/4):sleepy?-.085*nod:.026*Math.sin(phase))
  const pose=style==='idle'?'kimong/idle':'expr/idle_'+style
  atlas.draw(c,pose,x,y-bob,h,Math.floor(b*2+i),1+.06*flinch,1-.08*flinch-.085*nod,flip,angle)
  if(studio) return // The studio handles its own pickets and chatter.
  const side=flip?-1:1
  if(sleepy) {
    c.save()
    const drift=(b%2)/2
    c.globalAlpha=1-drift
    text(c,'z',x+side*h*.29,y-h*(.96+drift*.25),21,'#684153',900)
    c.restore()
  }
  if(style==='grin' || style==='sparkle')
    spark(c,x+side*h*.46,y-h-6,10+3*Math.cos(phase),gold)
}

// The debut crew share the original animation frames, including the full jump.
export function floorCrew(c:Context,atlas:AtlasManager,beat:number,hold:boolean,success:boolean) {
  for(const [i,x] of [125,354].entries()) {
    const t=(beat+.4*i)%1, hop=Math.sin(t*Math.PI)
    const cel=hold?'glare':success?'hd-success':hop>.7?'jump_rise':'idle'
    atlas.draw(c,'kimong/'+cel,x,586-hop*(success?32:16),141,Math.floor(beat*4),1,1,!!i,
      (i?1:-1)*.06*Math.cos(beat*tau))
  }
}
