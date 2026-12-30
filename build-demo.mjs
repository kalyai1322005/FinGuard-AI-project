import {readFileSync,writeFileSync} from 'node:fs'
const read=f=>readFileSync(new URL('./public/'+f,import.meta.url),'utf8')
const code=read('engine.mjs').replace(/^export /gm,'')+'\n'+read('app.mjs').replace(/^import .*$/m,'').replace('const demo=false','const demo=true')
const html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+read('style.css')+'</style>').replace('<script type="module" src="app.mjs"></script>',()=>'<script type="module">'+code+'</script>')
writeFileSync('FinGuard-Demo.html',html)
