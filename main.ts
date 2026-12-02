// Tiny spreadsheet: a SPEC-exact evaluator for the kit's formula subset.
// Errors, coercions, comparisons, lookups and cycles follow program/generator/subject/SPEC.md.
import*as fs from'node:fs';
const I=process.env.MAKEFUN_INPUT_DIR??'/input',O=process.env.MAKEFUN_OUTPUT_DIR??'/output';
const N=v=>typeof v==='number',T=v=>typeof v==='string',L=v=>typeof v==='boolean';
const isE=v=>T(v)&&v[0]==='#';
const E=s=>'#'+(s||'VALUE')+(s==='N/A'||s==='NAME?'?'':'!');
const ops=['=','<>','<','>','<=','>='],fl=Math.floor;
const TOK=/\s*(?:(\d+(?:\.\d+)?)|("(?:[^"]|"")*")|(\$?[A-Z]\$?\d+(?::\$?[A-Z]\$?\d+)?)(?![\w.(])|([A-Za-z_][\w.]*)|(<>|<=|>=|[-+*/^&=<>%(),]))/y;
const at=s=>[s.charCodeAt(0)-64,+s.slice(1)];
function parse(s){
const t=[];let i=0,m;TOK.lastIndex=0;
while(TOK.lastIndex<s.length&&(m=TOK.exec(s)))t.push(m);
const op=x=>t[i]?.[5]===x;
const bin=(next,xs)=>()=>{let a=next();while(t[i]&&xs.includes(t[i][5]))a=['b',t[i++][5],a,next()];return a;};
let cmp;
const prim=()=>{
const x=t[i++];
if(x[1])return['l',+x[1]];
if(x[2])return['l',x[2].slice(1,-1).replaceAll('""','"')];
if(x[3]){
const[a,b=a]=x[3].replaceAll('$','').split(':').map(at);
return['g',[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]];
}
if(x[4]){
const w=x[4].toUpperCase();
if(!op('('))return['l',w==='TRUE'||w==='FALSE'?w==='TRUE':E('NAME?')];
i++;const a=[];
while(!op(')')){a.push(cmp());if(op(','))i++;else break;}
i++;return['f',w,a];
}
const e=cmp();i++;return e;
};
const un=()=>op('-')||op('+')?['u',t[i++][5],un()]:prim();
const pct=()=>{let a=un();while(op('%')){i++;a=['p',a];}return a;};
cmp=bin(bin(bin(bin(bin(pct,['^']),['*','/']),['+','-']),['&']),ops);
return cmp();
}
const days=(y,m,d)=>{
y-=m<=2?1:0;
const e=fl(y/400),a=y-e*400;
return e*146097+a*365+fl(a/4)-fl(a/100)+fl((153*(m+(m>2?-3:9))+2)/5)+d-1-719468;
};
const civil=z=>{
z+=719468;
const e=fl(z/146097),d=z-e*146097;
const y=fl((d-fl(d/1460)+fl(d/36524)-fl(d/146096))/365);
const a=d-(365*y+fl(y/4)-fl(y/100)),p=fl((5*a+2)/153),m=p+(p<10?3:-9);
return[y+e*400+(m<=2?1:0),m,a-fl((153*p+2)/5)+1];
};
const EP=days(1899,12,30);
const num=v=>isE(v)?v:N(v)?v:L(v)?+v:v==null?0:T(v)&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?%?$/i.test(v.trim())?+v.trim().replace(/%$/,'')/(v.trim().endsWith('%')?100:1):E();
const txt=v=>isE(v)?v:v==null?'':T(v)?v:L(v)?v?'TRUE':'FALSE':String(Number(v.toPrecision(15)));
const boo=v=>isE(v)?v:L(v)?v:N(v)?v!==0:v==null?false:T(v)&&/^(true|false)$/i.test(v)?/^true$/i.test(v):E();
const int=v=>{v=num(v);return N(v)?Math.trunc(v):v;};
function wb(src){
const cs=new Map(),os=[],key=(c,r)=>r*32+c;
for(const line of src.split('\n'))if(line){
const[s,x]=line.split('\t'),[c,r]=at(s),k=key(c,r);
if(x[0]==='='){cs.set(k,{a:parse(x.slice(1))});os.push(s);}
else cs.set(k,{v:x[0]==="'"?x.slice(1):x==='TRUE'?true:x==='FALSE'?false:/^-?\d+(\.\d+)?$/.test(x)?+x:x});
}
const dep=(n,out)=>{
if(!n)return;
if(n[0]==='g'){
const q=n[1];
for(let r=q[1];r<=q[3];r++)for(let c=q[0];c<=q[2];c++)out.push(key(c,r));
}
else for(const x of n[0]==='f'?n[2]:n.slice(n[0]==='p'?1:2))dep(x,out);
};
for(const[k,x]of cs)if(x.a){const a=[];dep(x.a,a);x.ds=a.filter(z=>cs.get(z)?.a);}
const cyc=new Set(),seen=new Set(),stk=[];
const dfs=k=>{
seen.add(k);stk.push(k);
for(const v of cs.get(k).ds){
if(!seen.has(v))dfs(v);
else if(stk.includes(v))for(let j=stk.indexOf(v);j<stk.length;j++)cyc.add(stk[j]);
}
stk.pop();
};
for(const[k,x]of cs)if(x.a&&!seen.has(k))dfs(k);
const get=(c,r)=>{
const x=cs.get(key(c,r));
if(!x)return null;
if(!x.a)return x.v;
if(cyc.has(key(c,r)))return E('CIRC');
if(x.done)return x.v;
x.done=1;return x.v=ev(x.a);
};
const rg=q=>{
const a=[];
for(let r=q[1];r<=q[3];r++)for(let c=q[0];c<=q[2];c++)a.push(get(c,r));
return a;
};
const qa=n=>n?.[0]==='g'?n[1]:null;
const comp=(a,b,op)=>{
const blank=x=>N(x)?0:T(x)?'':L(x)?false:null;
if(a==null)a=blank(b);
if(b==null)b=blank(a);
const rank=x=>N(x)?0:T(x)?1:L(x)?2:-1;
let d=rank(a)-rank(b);
if(!d){
if(T(a)){a=a.toLowerCase();b=b.toLowerCase();}
d=a<b?-1:a>b?1:0;
}
return[!d,!!d,d<0,d>0,d<=0,d>=0][ops.indexOf(op)];
};
const lookup=(v,a,t)=>{
let found=-1;
for(let i=0;i<a.length;i++){
const x=a[i];
if(x==null||typeof x!==typeof v||isE(x))continue;
const c=comp(x,v,t===0?'=':t>0?'<=':'>=');
if(c){found=i;if(!t)break;}
else if(t)break;
}
return found;
};
const ev=n=>{
const[k,a,b,c]=n;
if(k==='l')return a;
if(k==='g')return a[0]===a[2]&&a[1]===a[3]?get(a[0],a[1]):E();
if(k==='u'||k==='p'){
const x=ev(b||a);
if(isE(x)||a==='+')return x;
const z=num(x);
return N(z)?k==='p'?z/100:-(z||0):z;
}
if(k==='b'){
const x=ev(b);
if(isE(x))return x;
const y=ev(c);
if(isE(y))return y;
if(ops.includes(a))return comp(x,y,a);
if(a==='&')return txt(x)+txt(y);
const p=num(x);
if(isE(p))return p;
const q=num(y);
if(isE(q))return q;
const z=a==='+'?p+q:a==='-'?p-q:a==='*'?p*q:a==='/'?q===0?E('DIV/0'):p/q:p===0&&q===0?E('NUM'):p===0&&q<0?E('DIV/0'):p<0&&!Number.isInteger(q)?E('NUM'):p**q;
return T(z)?z:Number.isFinite(z)?z:E('NUM');
}
const f='SUM AVERAGE MIN MAX COUNT IF VLOOKUP INDEX MATCH CONCAT LEFT RIGHT LEN DATE YEAR MONTH DAY'.split(' ').indexOf(a);
if(f<0)return E('NAME?');
const xs=b,len=xs.length;
const ar=(lo,hi=lo)=>len<lo||len>hi;
const arg=(i,fn=num)=>fn(ev(xs[i]));
if(f===5){
if(ar(2,3))return E();
const z=arg(0,boo);
if(T(z))return z;
return z?ev(xs[1]):len===3?ev(xs[2]):false;
}
if(f<5||f===9){
if(ar(1,99))return E();
let vs=[],sum=0,ct=0;
for(const n of xs){
const q=qa(n);
for(const x of q?rg(q):[ev(n)]){
if(f===4){
if(N(x)||!q&&(L(x)||T(x)&&N(num(x))))ct++;
continue;
}
if(isE(x))return x;
if(f===9)vs.push(txt(x));
else{
const z=q?x:num(x);
if(!q&&!N(z))return z;
if(N(z)){sum+=z;ct++;vs.push(z);}
}
if(!Number.isFinite(sum))return E('NUM');
}
}
return f===4?ct:f===9?vs.join(''):f===1?ct?sum/ct:E('DIV/0'):f===0?sum:ct?Math[f===2?'min':'max'](...vs):0;
}
if(f===6||f===8){
if(ar(2,f===6?4:3))return E();
const v=ev(xs[0]);
if(isE(v))return v;
if(v==null)return E('N/A');
const q=qa(xs[1]);
if(!q)return E();
let col=1,type=1;
if(f===6){
if(len<3)return E();
const z=arg(2,int);
if(T(z))return z;
col=z;
if(len>3){
const z=arg(3,boo);
if(T(z))return z;
type=z?1:0;
}
if(col<1)return E();
if(col>q[2]-q[0]+1)return E('REF');
}
else{
if(len>2){
const z=arg(2);
if(T(z))return z;
type=Math.sign(z);
}
if(q[3]>q[1]&&q[2]>q[0])return E('N/A');
}
const i=lookup(v,rg(f===6?[q[0],q[1],q[0],q[3]]:q),type);
return i<0?E('N/A'):f===6?get(q[0]+col-1,q[1]+i):i+1;
}
if(f===7){
if(ar(2,3))return E();
const q=qa(xs[0]);
if(!q)return E();
let r=arg(1,int),c=len===3?arg(2,int):1;
if(len===2&&q[1]===q[3]&&q[2]>q[0]){c=r;r=1;}
if(T(r))return r;
if(T(c))return c;
if(r<1||c<1)return E();
if(r>q[3]-q[1]+1||c>q[2]-q[0]+1)return E('REF');
return get(q[0]+c-1,q[1]+r-1);
}
if(f>=10&&f<=12){
if(ar(1,f===12?1:2))return E();
const x=arg(0,txt);
if(isE(x))return x;
if(f===12)return x.length;
const z=len===2?arg(1,int):1;
if(T(z))return z;
if(z<0)return E();
return f===10?x.slice(0,z):z?x.slice(-z):'';
}
if(f===13){
if(ar(3))return E();
const a=xs.map(x=>int(ev(x)));
if(a.some(T))return a.find(T);
const[y,m,d]=a;
if(y<1900||y>9999)return E('NUM');
const t=y*12+m-1,yy=fl(t/12);
const s=days(yy,t-yy*12+1,1)+d-1-EP;
return s<61||s>2958465?E('NUM'):s;
}
if(ar(1))return E();
const x=arg(0);
if(T(x))return x;
const s=fl(x);
return s<61||s>2958465?E('NUM'):civil(s+EP)[f-14];
};
const fmt=v=>T(v)?isE(v)?v:JSON.stringify(v):L(v)?v?'TRUE':'FALSE':String(v||0);
return os.map(s=>{const[c,r]=at(s);return s+'\t'+fmt(get(c,r))+'\n';}).join('');
}
for(const id of fs.readdirSync(I).sort()){
fs.mkdirSync(O+'/'+id,{recursive:true});
fs.writeFileSync(O+'/'+id+'/values.txt',wb(fs.readFileSync(I+'/'+id+'/workbook.txt','utf8')));
}
