import { checked } from '../engine/ChartLinter'
import { emptyChart, spell } from './ch02_spell'
import { addStudio, ch06, CUT } from './ch06_npose'

export const transition = emptyChart('m1-transition', CUT+ch06.length)
for (let i = 0; i < 12; i += 4) spell(transition, i, 'A')
transition.phrases.push({ beat: 12, pattern: 'cut', length: 4 })
transition.cues.push({ beat: 12, name: 'cue_ch02_bell_1' }, { beat: 13, name: 'cue_ch02_bell_2' },
  { beat: CUT-2, name: 'anchor_ch02_tick' }, { beat: CUT-1, name: 'anchor_ch02_tick' })
transition.cuts.push(CUT)
addStudio(transition,CUT)
checked(transition)
