// Research prototype: closed OHLC candles only.
export function analyze(candles) {
 if (!Array.isArray(candles)||candles.length<25) throw Error('At least 25 closed candles required');
 for (const c of candles) if (![c.open,c.high,c.low,c.close,c.volume].every(Number.isFinite)||c.low<=0||c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close)||c.volume<0) throw Error('Invalid OHLCV');
 const history=candles.slice(0,-1), last=candles.at(-1), n=history.length;
 const highs=[], lows=[];
 for(let i=2;i<n-2;i++){
 const w=history.slice(i-2,i+3);
 if(w.every(c=>c.high<=history[i].high)) highs.push({i,p:history[i].high});
 if(w.every(c=>c.low>=history[i].low)) lows.push({i,p:history[i].low});
 }
 if(highs.length<2||lows.length<2)return {status:'insufficient-pivots'};
 const [h1,h2]=highs.slice(-2),[l1,l2]=lows.slice(-2);
 const resistance=(h1.p+h2.p)/2, slope=(l2.p-l1.p)/(l2.i-l1.i);
 const support=l2.p+slope*(n-l2.i);
 const height=resistance-l1.p;
 if(Math.abs(h1.p-h2.p)/resistance>0.015||slope<=0||support>=resistance||height<=0)return {status:'no-ascending-triangle'};
 const meanVolume=history.slice(-20).reduce((s,c)=>s+c.volume,0)/20;
 const confirmed=last.close>resistance&&last.volume>meanVolume*1.5;
 const status=last.close<support?'invalidated':confirmed?'breakout-confirmed':last.close>resistance?'breakout-unconfirmed':'developing';
 return {pattern:'ascending-triangle',status,support,resistance,volumeRatio:meanVolume?last.volume/meanVolume:null,scenarios:[
 {condition:'Close above resistance with volume confirmation',target:resistance+height},
 {condition:'Close below rising support',target:Math.max(0,support-height)},
 {condition:'Remain inside boundaries',target:null}],probability:null};
}
