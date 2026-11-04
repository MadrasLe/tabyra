const html = `<!doctype html><html lang="pt-BR"><title>Oficina DevTools</title><style>body{font:18px system-ui;padding:35px;background:#f5f7fc;color:#273145}button{font:inherit;padding:10px 18px}pre{padding:18px;background:white;border-radius:12px;white-space:pre-wrap}</style><h1>DevTools do Tabyra</h1><p>Console, erros e rede na mesma aba compartilhada.</p><button id="test" onclick="runDemo()">Testar API</button><pre id="result">Pronto para inspecionar.</pre><script>window.tabyraExample={answer:41}; console.info('Aplicação pronta para diagnóstico'); async function runDemo(){console.log('Consultando API de demonstração');const response=await fetch('/devtools/api',{method:'POST',headers:{'Content-Type':'application/json','X-Demo':'Tabyra'},body:JSON.stringify({name:'Gabriel',action:'diagnosticar'})});const value=await response.json();document.querySelector('#result').textContent=JSON.stringify(value,null,2);console.warn('Exemplo de aviso: valide a resposta antes de continuar');return value;}</script></html>`;
function serve(req,res) {
  if (req.url === '/devtools') {res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return true;}
  if (req.url === '/devtools/api') {
    let body='';req.on('data',chunk=>body+=chunk);req.on('end',()=>{res.writeHead(201,{'Content-Type':'application/json','X-Demo-Response':'ok'});res.end(JSON.stringify({ok:true,received:body,status:'Inspeção completa'}));});return true;
  }
  if (req.url === '/devtools/failure') {res.writeHead(503,{'Content-Type':'application/json'});res.end('{"error":"fixture-only"}');return true;}
  if (req.url === '/devtools/redirect') {res.writeHead(302,{Location:'/devtools/api'});res.end();return true;}
  if (req.url === '/devtools/abort') {req.socket.destroy();return true;}
  if (req.url === '/devtools/large') {res.setHeader('Content-Type','text/plain');res.end('x'.repeat(300000));return true;}
  return false;
}
module.exports={serve,html};
