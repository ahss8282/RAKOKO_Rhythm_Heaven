import type { Lane } from './ChartLinter'

const oneKey=new Set(['Space','KeyA','KeyJ','KeyZ'])
const left=new Set(['KeyA','ArrowLeft','KeyZ'])
const right=new Set(['KeyJ','ArrowRight','KeyD','KeyK','KeyL'])
export function keyLane(code:string,twoButton=false,remix=false):Lane|undefined {
  if(!twoButton) return oneKey.has(code) || remix && code==='KeyD'?'any':undefined
  return left.has(code)?'left':right.has(code)?'right':undefined
}
export function pointerLane(x:number,width:number):Lane {
  return x<width/2?'left':'right'
}

// Browsers report a second mouse button as a pointermove while another is
// held. Compare button masks so a chord has two distinct press/release edges.
export class StagePointer {
  private buttons=new Map<number,number>()
  constructor(private tap:(e:PointerEvent)=>void,
              private assist:(source:string,held:boolean)=>void) {}

  update(e:PointerEvent) {
    const id=e.pointerId, before=this.buttons.get(id)??0
    if(!before && e.type!=='pointerdown') return
    const after=e.type==='pointercancel' || e.type==='lostpointercapture' || e.type==='pointerup' ? 0 : e.pointerType==='touch' ? 1 : e.buttons
    if(after) this.buttons.set(id,after)
    else this.buttons.delete(id)
    if(e.pointerType!=='touch' && ((before^after)&2)) this.assist('right'+id,!!(after&2))
    if((after&1) && !(before&1)) this.tap(e)
  }

  reset() {
    for(const [id,mask] of this.buttons) if(mask&2) this.assist('right'+id,false)
    this.buttons.clear()
  }
}
