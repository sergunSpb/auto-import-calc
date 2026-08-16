// Букмарклет: выполняется на открытой странице объявления (Copart/IAAI/che168),
// вычитывает данные из DOM/внутреннего API площадки и открывает калькулятор
// с заполненными query-параметрами (см. importParams.ts). Работает в браузере
// пользователя, поэтому CORS и антибот площадок не мешают.
//
// Извлечение — best-effort: вёрстка площадок меняется, поэтому всё, что не
// удалось достать, пользователь заполняет руками.
// Окно открывается синхронно в момент клика (пока жив user gesture), иначе
// после await fetch браузер заблокирует open() как попап.
const SRC = `(async()=>{
const A='__APP__';
const w=open('about:blank');
const h=location.hostname;
const q={url:location.href};
const num=s=>{const m=String(s??'').replace(/[\\s,]/g,'').match(/\\d+(\\.\\d+)?/);return m?+m[0]:''};
const ccL=s=>{const m=String(s??'').match(/(\\d+(?:\\.\\d+)?)\\s*[TL]/i);return m?Math.round(+m[1]*1000):''};
const year=s=>{const m=String(s??'').match(/(19|20)\\d{2}/);return m?m[0]+'-06':''};
try{
if(h.endsWith('copart.com')){
  const id=(location.pathname.match(/\\/lot\\/(\\d+)/)||[])[1];
  if(id){
    const r=await fetch('/public/data/lotdetails/solr/'+id,{headers:{accept:'application/json'}});
    const d=((await r.json()).data||{}).lotDetails||{};
    q.name=d.ld||'';q.price=d.bnp||d.la||'';q.cur=d.cuc||'USD';
    q.ym=year(d.ld)||year(d.lcy);q.cc=ccL(d.egn);
    q.fuel=/ELECTRIC/i.test(d.ft||'')?'ev':'ice';
  }
}else if(h.endsWith('iaai.com')){
  const t=(document.querySelector('h1')||{}).textContent||document.title;
  q.name=t.replace(/\\s+/g,' ').trim().slice(0,80);q.ym=year(t);q.cur='USD';
  const eng=[...document.querySelectorAll('li,dd,span')].map(e=>e.textContent||'').find(s=>/engine/i.test(s)&&/\\dL/i.test(s));
  q.cc=ccL(eng||t);
}else if(h.endsWith('bid.cars')){
  const t=(document.querySelector('h1')||{}).textContent||document.title;
  q.name=t.replace(/\\s+/g,' ').trim().slice(0,80);q.ym=year(t);q.cur='USD';
  const b=document.body.innerText;
  const p=(b.match(/(?:Buy now|Final bid|Current bid|Купить сейчас|Финальная ставка|Текущая ставка)[^$]{0,60}\\$ ?([\\d,\\u00A0 ]{2,})/i)||[])[1];
  if(p)q.price=num(p);
  const e=(b.match(/(?:Engine|Двигатель)[^\\n]{0,40}?(\\d(?:\\.\\d)?)\\s*L/i)||[])[1];
  q.cc=e?Math.round(+e*1000):ccL(t);
  if(/(?:Fuel|Топливо)[^\\n]{0,30}(?:Electric|Электро)/i.test(b))q.fuel='ev';
}else if(h.endsWith('che168.com')){
  const t=(document.querySelector('h3.car-brand-name,h1')||{}).textContent||document.title;
  q.name=t.replace(/\\s+/g,' ').trim().slice(0,80);q.ym=year(t);q.cur='CNY';
  const p=num((document.querySelector('#overlayPrice,.brand-price-item,.price')||{}).textContent);
  if(p)q.price=Math.round(p*10000);
  q.cc=ccL(t);
  if(/纯电|新能源/.test((document.body.textContent||'').slice(0,5000)))q.fuel='ev';
}
}catch(e){}
Object.keys(q).forEach(k=>{if(q[k]===''||q[k]==null)delete q[k]});
const d=A+'?'+new URLSearchParams(q);
if(w)w.location=d;else location.href=d;
})()`

export function bookmarkletHref(appUrl: string): string {
  return `javascript:${encodeURIComponent(SRC.replace('__APP__', appUrl))}`
}
