import test from 'node:test'
import assert from 'node:assert/strict'
import { decimalText, structuredRfqLines, structuredOfferLines } from '../src/offer.js'
import { reorderDraft } from '../src/buyerExtras.js'

const productId='11111111-1111-4111-8111-111111111111'
const secondProductId='22222222-2222-4222-8222-222222222222'
const quoteItemId='33333333-3333-4333-8333-333333333333'
const secondQuoteItemId='44444444-4444-4444-8444-444444444444'

test('decimalText normalizes Persian and Arabic decimal input',()=>{
  assert.equal(decimalText(' ۱۲٫۵ '),'12.5')
  assert.equal(decimalText('٣.٢٥'),'3.25')
})

test('structured RFQ lines preserve exact quantities and normalize digits',()=>{
  assert.deepEqual(structuredRfqLines([{product_id:productId,quantity:' ۲٫۵ ',notes:' پروژه '}]),[{product_id:productId,quantity:'2.5',notes:'پروژه'}])
})

test('structured RFQ lines reject duplicate, invalid and non-positive products',()=>{
  for(const rows of [
    [],
    [{product_id:'bad',quantity:'1'}],
    [{product_id:productId,quantity:'0'}],
    [{product_id:productId,quantity:'1.2345'}],
    [{product_id:productId,quantity:'1'},{product_id:productId,quantity:'2'}]
  ])assert.throws(()=>structuredRfqLines(rows))
})

test('structured offer lines require unique quote-item and product lineage',()=>{
  const row={quote_item_id:quoteItemId,product_id:productId,quantity:'۲٫۵',unit_price:'1000.50'}
  assert.deepEqual(structuredOfferLines([row]),[{...row,quantity:'2.5'}])
  assert.throws(()=>structuredOfferLines([{...row,quote_item_id:''}]))
  assert.throws(()=>structuredOfferLines([{...row,unit_price:'0'}]))
  assert.throws(()=>structuredOfferLines([row,{...row,quote_item_id:secondQuoteItemId}]))
  assert.throws(()=>structuredOfferLines([row,{...row,quote_item_id:secondQuoteItemId,product_id:secondProductId,unit_price:'2'},{...row,quote_item_id:secondQuoteItemId,product_id:secondProductId,unit_price:'3'}]))
})

test('reorder creates structured lines only when active product units still match',()=>{
  const order={vendor_id:'vendor-1',delivery_city:'تهران',ls_order_items:[{product_id:productId,quantity:'2.500',unit:'kg',ls_products:{name:'میلگرد',specification:'A3'}}]}
  const product={id:productId,name:'میلگرد',spec:'A3',unitCode:'kg'}
  const result=reorderDraft(order,[product])
  assert.equal(result.structured,true)
  assert.deepEqual(result.lines,[{product_id:productId,quantity:'2.500',notes:'',unit:'kg'}])
  assert.equal(result.draft.vendorIds[0],'vendor-1')
})

test('reorder falls back to legacy text when a unit changed or product is inactive',()=>{
  const order={vendor_id:'vendor-1',ls_order_items:[{product_id:productId,quantity:'2',unit:'kg',ls_products:{name:'میلگرد'}}]}
  assert.equal(reorderDraft(order,[{id:productId,name:'میلگرد',unitCode:'ton'}]).structured,false)
  assert.equal(reorderDraft(order,[]).structured,false)
  assert.match(reorderDraft(order,[]).draft.product,/میلگرد/)
})
