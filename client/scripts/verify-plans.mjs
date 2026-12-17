import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const server = await createServer({ root: fileURLToPath(new URL('..', import.meta.url)), server: { middlewareMode: true }, appType: 'custom' })
try {
  const { planCost, cheapestPlan, checkoutAmount, formatOrderCode, familyTitle, givenName, emailSuggestion, oneYearLater, CITIES, PROVINCES, vndInWords } = await server.ssrLoadModule('/src/features/plans/checkout.ts')
  const plans = [
    { id: 'small', price: 99000, member_limit: 31 },
    { id: 'big', price: 249000, member_limit: 100 },
    { id: 'payg', price: 3500, member_limit: null },
  ]
  assert.equal(planCost(plans[0], 31), 99000)
  assert.equal(planCost(plans[0], 32), null)
  assert.equal(planCost(plans[2], 40), 140000)
  assert.equal(checkoutAmount(plans[0], 10), 99000)
  assert.equal(checkoutAmount(plans[2], 12), 42000)
  assert.equal(checkoutAmount(plans[2], 0), 3500)
  assert.equal(formatOrderCode(100001, 'fam-12345678'), 'HH-100001')
  assert.equal(formatOrderCode(null, 'abcdef12-3456'), 'HH-ABCDEF12')
  assert.equal(cheapestPlan(plans, 20).id, 'payg')
  assert.equal(vndInWords(249000), 'Hai trăm bốn mươi chín nghìn đồng')
  assert.equal(vndInWords(3500), 'Ba nghìn năm trăm đồng')
  assert.equal(vndInWords(1005000), 'Một triệu không trăm linh năm nghìn đồng')
  assert.equal(vndInWords(21015), 'Hai mươi mốt nghìn không trăm mười lăm đồng')
  assert.equal(vndInWords(0), 'Không đồng')
  assert.equal(cheapestPlan(plans, 30).id, 'small')
  assert.equal(cheapestPlan(plans, 80).id, 'big')
  assert.equal(cheapestPlan(plans, 500).id, 'payg')
  assert.equal(familyTitle('  nguyễn ', 'bến  tre'), 'Họ Nguyễn · Bến Tre')
  assert.equal(familyTitle('Họ trần', ''), 'Họ Trần')
  assert.equal(familyTitle('dòng họ LÊ', ''), 'Họ Lê')
  assert.equal(familyTitle('  ', 'Huế'), '')
  assert.equal(givenName('nguyễn thị lan'), 'Lan')
  assert.equal(emailSuggestion('Lan@Gmial.com'), 'lan@gmail.com')
  assert.equal(emailSuggestion('lan@gmail.com'), null)
  assert.equal(emailSuggestion('lan@a@gmial.com'), null)
  assert.equal(oneYearLater(new Date(2026, 11, 12)).toDateString(), new Date(2027, 11, 12).toDateString())
  assert.equal(new Set([...CITIES, ...PROVINCES]).size, 34)
} finally { await server.close() }

console.log('plan pricing, family title and email suggestion checks passed')
