import { createIcons, LayoutGrid, Signal, BadgeCheck, UsersRound, ShieldCheck, Volume2, VolumeX, Settings,
  AudioLines, LockKeyhole, Play, MessagesSquare, Pause, Smile, SendHorizontal, ArrowLeft, X, Timer, PawPrint,
  RotateCcw, Check, Lightbulb, Download, House, Radio, Trophy, ArrowRight, Zap, ChevronRight } from 'lucide'

export function icons() {
  createIcons({ icons: { LayoutGrid, Signal, BadgeCheck, UsersRound, ShieldCheck, Volume2, VolumeX, Settings,
    AudioLines, LockKeyhole, Play, MessagesSquare, Pause, Smile, SendHorizontal, ArrowLeft, X, Timer, PawPrint,
    RotateCcw, Check, Lightbulb, Download, House, Radio, Trophy, ArrowRight, Zap, ChevronRight },
    attrs: { 'stroke-width': 2.15, 'aria-hidden': 'true' } })
}
export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export function setText(el:HTMLElement,value:string) {
  if(el.textContent!==value) el.textContent=value
}
