const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const src=fs.readFileSync('src/panel.js','utf8');
const parser=src.slice(src.indexOf('const currencyNumber='),src.indexOf('const currencyFormat='));
const parse=vm.runInNewContext(parser+'\ncurrencyNumber');
test('small dot-decimal amounts are not multiplied by one thousand',()=>{
 assert.equal(parse('0.125'),0.125);
 assert.equal(parse('0.001'),0.001);
 assert.equal(parse('1234.567'),1234.567);
});
test('unambiguous English grouped decimal and repeated groups are recognized',()=>{
 assert.equal(parse('1,234.56'),1234.56);
 assert.equal(parse('12,345,678.90'),12345678.90);
 assert.equal(parse('1,234,567'),1234567);
});
test('existing Turkish amounts and ordinary ungrouped decimals retain meaning',()=>{
 for(const [x,n] of [['1.234,56',1234.56],['1234,56',1234.56],['1.234.567',1234567],['1.234',1234],['12.50',12.5],['1,234',1.234],['100',100],['1 234,56',1234.56],['0,125',0.125],['.5',0.5],['-1,23',-1.23]])assert.equal(parse(x),n,x);
});
test('malformed mixed groupings or non-decimal input are rejected',()=>{
 for(const x of ['1.234.56','1.23,45','1,23.45','4,5,6','0x10','1e3','1 2','abc','']) assert.ok(Number.isNaN(parse(x)),x);
});
