const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const panel=fs.readFileSync('src/panel.js','utf8');
const start=panel.indexOf('function validDate('),end=panel.indexOf('function log(',start);
assert.ok(start>=0&&end>start);
function query(filetype,q='example'){
 const state={q,logic:[],operator:[],site:'',urlPath:'',exclude:'',filetype,after:'',before:''};
 const ctx={state};vm.createContext(ctx);
 vm.runInContext(panel.slice(start,end)+'\nglobalThis.makeQuery=query;',ctx);
 return ctx.makeQuery();
}
test('single-character C and header file extensions are preserved',()=>{
 assert.equal(query('.C'),'example filetype:c');
 assert.equal(query('h'),'example filetype:h');
});
test('mixed short and standard extensions are normalized, deduplicated and grouped',()=>{
 assert.equal(query('.C, .h, PDF, c, CPP'),'example (filetype:c OR filetype:h OR filetype:pdf OR filetype:cpp)');
});
test('ordinary extensions, invalid tokens and filetype-only searches retain safe behavior',()=>{
 assert.equal(query('PDF, ..h, a:b, longextensionvalue, c++'),'example filetype:pdf');
 assert.equal(query('.h',''),'filetype:h');
});
