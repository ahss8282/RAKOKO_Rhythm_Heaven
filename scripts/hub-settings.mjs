import assert from 'node:assert/strict'

export const parts = [
  ['ch01','ch02','ch06','ch04','remix-1'],
  ['ch07','ch05','ch03','sebae','remix-2'],
  ['bongpang','ch10','ch11','signoff','final-remix']
]

// Check the current tab without reselecting it, so stale cards after a toggle fail.
export async function checkPart(page,part,remixOpen,clears=0) {
  const tracks=parts[part-1]
  const open=remixOpen?tracks:tracks.slice(0,4)
  assert.equal(await page.getAttribute('[data-part="'+part+'"]','aria-selected'),'true')
  assert.equal(await page.locator('.channel').count(),5)
  assert.deepEqual(await page.locator('.channel.open[aria-disabled=false]').evaluateAll(nodes=>nodes.map(n=>n.dataset.track)),open)
  assert.deepEqual(await page.locator('.channel-slot:not(.feature) .code').allTextContents(),
    [1,2,3,4].map(n=>'CH.'+String((part-1)*4+n).padStart(2,'0')))
  assert.equal(await page.innerText('#openCount'),open.length+' / 5 OPEN')
  if(!remixOpen) {
    const locked=page.locator('.feature .locked[aria-disabled=true]')
    assert.equal(await locked.getAttribute('data-track'),tracks[4])
    assert.equal(await locked.locator('.pending').innerText(),clears+'/4 클리어 시 해금')
  }
}

export async function checkFreshHub(page) {
  assert.deepEqual(await page.evaluate(()=>['rakoko.unlockAll','rakoko.skipPractice','rakoko.chaos'].map(k=>localStorage.getItem(k))),[null,null,null])
  await page.click('#settings')
  assert.equal(await page.isChecked('#preferences:visible #unlockAll'),false)
  assert.equal(await page.getByRole('switch',{name:'연습 자동 스킵'}).isChecked(),false)
  assert.equal(await page.isChecked('#preferences:visible #chaos'),true)
  await page.click('#settings')
  for(const part of [1,2,3]) {
    if(part!==1) await page.click('[data-part="'+part+'"]')
    await checkPart(page,part,false)
  }
  await page.click('[data-part="1"]')
}

export async function setSwitch(page,id,enabled) {
  await page.click('#settings')
  await page.setChecked('#'+id,enabled)
  await page.click('#settings')
  assert.equal(await page.evaluate(id=>localStorage.getItem('rakoko.'+id),id),String(enabled))
}
