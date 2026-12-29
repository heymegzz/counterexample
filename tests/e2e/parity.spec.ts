import {expect,test} from '@playwright/test'
import native from './golden.json' with { type: 'json' }

test('all fifteen browser witnesses agree with independent native results', async({page})=>{
 test.setTimeout(180000)
 await page.goto('/playground')
 for(const c of native){
  await page.locator('.pagehead select').selectOption(c.id)
  await page.locator('.pagehead button').filter({hasText:'Replay'}).click()
  await expect(page.locator('.evidence h3'),c.id).toContainText('Counterexample')
  const out=await page.locator('.evidence table').evaluateAll(tables=>tables.map(t=>Array.from(t.querySelectorAll('tbody tr'),tr=>Array.from(tr.querySelectorAll('td'),td=>td.textContent==='NULL'?null:td.textContent?.toLowerCase()))))
  const expected=[c.reference,c.candidate]
  for(let i=0;i<2;i++){
   const sort=(rows:unknown[])=>rows.map(row=>JSON.stringify(row)).sort()
   expect(sort(out[i]??[]),c.id).toEqual(sort(expected[i]))
  }
 }
})
