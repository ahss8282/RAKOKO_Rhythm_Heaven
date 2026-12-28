export const mint = '#00ffa3', gold = '#ffc754', ink = '#211c2b', tau = 2*Math.PI
export type Context = CanvasRenderingContext2D
// Paint in the stage's native 1280 × 720 pixel coordinates, cropping the
// backing store to the actual bounds (including any shadow padding).
export function layer(x:number,y:number,w:number,h:number,paint:(ctx:Context)=>void,scale=1) {
  const bitmap=document.createElement('canvas')
  bitmap.width=w*scale
  bitmap.height=h*scale
  const ctx=bitmap.getContext('2d')!
  ctx.scale(scale,scale)
  ctx.translate(-x,-y)
  paint(ctx)
  return (c:Context,dx=0,dy=0)=>c.drawImage(bitmap,x+dx,y+dy,w,h)
}

export const clamp=(v:number)=>Math.max(0,Math.min(1,v))
export function smooth(v:number) {
  const t=clamp(v)
  return t*t*(3-2*t)
}
export function ellipse(c:Context,x:number,y:number,rx:number,ry:number,fill:string,line?:string,width=2) {
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=fill;c.fill()
  if(line) { c.strokeStyle=line;c.lineWidth=width;c.stroke() }
}
export function polygon(c:Context, points:number[], fill:string|CanvasGradient, line?:string,width=2) {
  c.beginPath()
  for(let j=0;j<points.length;j+=2) c.lineTo(points[j],points[j+1])
  c.closePath(); c.fillStyle=fill;c.fill()
  if(line) { c.strokeStyle=line;c.lineWidth=width;c.stroke() }
}
export function rect(c: Context, x:number, y:number, w:number, h:number, r:number, fill:string, line?:string) {
  c.beginPath(); c.roundRect(x,y,w,h,r); c.fillStyle=fill; c.fill()
  if (line) { c.lineWidth=2; c.strokeStyle=line; c.stroke() }
}
export function circle(c:Context, x:number, y:number, r:number, fill:string, line?:string, width=2) {
  if(c.shadowBlur>2) c.shadowBlur=2
  c.beginPath(); c.arc(x,y,r,0,tau); c.fillStyle=fill; c.fill()
  if (line) { c.strokeStyle=line; c.lineWidth=width; c.stroke() }
}
export function text(c:Context, s:string, x:number, y:number, size:number, color:string, weight=800, align:CanvasTextAlign='center') {
  c.font = weight+' '+size+'px "Pretendard Variable", sans-serif'
  c.fillStyle=color; c.textAlign=align; c.textBaseline='middle'
  c.fillText(s,x,y)
}
export function spark(c:Context,x:number,y:number,r:number,color:string) {
  c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r*.24,y-r*.24);c.lineTo(x+r*.8,y)
  c.lineTo(x+r*.24,y+r*.24);c.lineTo(x,y+r);c.lineTo(x-r*.24,y+r*.24)
  c.lineTo(x-r*.8,y);c.lineTo(x-r*.24,y-r*.24);c.closePath();c.fillStyle=color;c.fill()
}
export function bell(c:Context,x:number,y:number,color:string) {
  c.fillStyle=color
  c.beginPath();c.arc(x,y-4,10,Math.PI,0);c.lineTo(x+14,y+8);c.lineTo(x-14,y+8);c.fill()
  circle(c,x,y+11,4,color); circle(c,x,y-14,2.5,color)
}
export function summoningCircle(violet=false) {
  const plate=document.createElement('canvas')
  plate.width=plate.height=520
  const c=plate.getContext('2d')!
  const red=violet?'#722fac':'#b83a2b', yellow=violet?'#c26bff':'#d99221'
  c.translate(260,260)
  for(const r of [98,104,159,186,193,212,219]) circle(c,0,0,r,'transparent',r%2?red:yellow,r===193?4:2)
  for(let i=0;i<2;i++) {
    c.rotate(Math.PI/3);c.beginPath()
    for(let j=0;j<3;j++) { c.lineTo(0,-185); c.rotate(tau/3) }
    c.closePath();c.strokeStyle=red;c.lineWidth=3;c.stroke()
  }
  for(let i=0;i<48;i++) {
    c.rotate(tau/48)
    if (i%6===0) {
      circle(c,0,-203,19,'#fff2cd',red,3)
      spark(c,0,-203,13,red)
    } else {
      c.fillStyle=yellow;c.fillRect(-1.5,-208,3,11)
    }
    if(i%2===0) spark(c,0,-144,i%4===0?10:5,red)
  }
  circle(c,0,0,67,'#ffefd0',red,3)
  c.fillStyle=red
  c.beginPath(); c.arc(0,0,67,-Math.PI/2,Math.PI/2)
  c.arc(0,33.5,33.5,Math.PI/2,-Math.PI/2);c.arc(0,-33.5,33.5,Math.PI/2,-Math.PI/2,true);c.fill()
  circle(c,0,-33.5,10,'#ffefd0');circle(c,0,33.5,10,red)
  return plate
}
