const SHEET='CARE_ito_rooms';
function doGet(){return ContentService.createTextOutput('CARE ito API OK');}
function doPost(e){try{return out_(run_(JSON.parse(e.postData.contents||'{}')))}catch(x){return out_({ok:false,error:String(x.message||x)})}}
function out_(v){return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(ContentService.MimeType.JSON)}
function run_(q){const l=LockService.getScriptLock();l.waitLock(20000);try{
const sh=sheet_(),rows=sh.getDataRange().getValues();let row=-1,s=null;
for(let i=1;i<rows.length;i++)if(String(rows[i][0])===String(q.room)){row=i+1;s=JSON.parse(rows[i][1]);break}
if(q.action==='create'){let id;do{id=String(Math.floor(100000+Math.random()*900000))}while(rows.some((r,i)=>i&&String(r[0])===id));let t=Utilities.getUuid()+Utilities.getUuid();s={token:t,status:'lobby',people:[],used:[],topic:null,revealed:false,results:[]};sh.appendRow([id,JSON.stringify(s),new Date()]);return{ok:true,room:id,token:t}}
if(!s)throw Error('ルームが見つかりません');let h=q.token&&q.token===s.token,p=s.people.find(x=>x.pid===q.pid);
if(q.action==='join'){if(s.status!=='lobby')throw Error('受付は終了しています');if(!q.name)throw Error('名前を入力してください');if(s.people.length>=100)throw Error('参加上限です');let id=Utilities.getUuid();s.people.push({pid:id,name:String(q.name).slice(0,20),number:null});save_(sh,row,s);return{ok:true,pid:id}}
if(q.action==='state'){if(h)return{ok:true,status:s.status,people:s.people.map(x=>({name:x.name,drawn:x.number!==null})),drawn:s.used.length,topic:s.topic,revealed:s.revealed,results:s.revealed?s.results:[]};if(!p)throw Error('参加者情報がありません');return{ok:true,status:s.status,people:s.people.map(x=>({name:x.name,drawn:x.number!==null})),drawn:s.used.length,myNumber:p.number,topic:s.topic,revealed:s.revealed}}
if(q.action==='start'){if(!h)throw Error('講師権限がありません');if(s.status!=='lobby'||!s.people.length)throw Error('参加者を確認してください');s.status='drawing'}
else if(q.action==='draw'){if(!p)throw Error('参加者情報がありません');if(s.status!=='drawing'||p.number!==null)throw Error('カードを引けません');let a=[];for(let n=1;n<=100;n++)if(!s.used.includes(n))a.push(n);let n=a[Math.floor(Math.random()*a.length)];p.number=n;s.used.push(n);if(s.people.every(x=>x.number!==null)){let ts=topics_(),t=ts[Math.floor(Math.random()*ts.length)];s.topic={category:t[0],text:t[1]};s.status='discussion'}save_(sh,row,s);return{ok:true,number:n}}
else if(q.action==='reveal'){if(!h)throw Error('講師権限がありません');if(s.status!=='discussion')throw Error('全員の配布完了後に公開できます');s.revealed=true;s.status='revealed';s.results=s.people.map(x=>({name:x.name,number:x.number})).sort((a,b)=>a.number-b.number)}
else if(q.action==='reset'){if(!h)throw Error('講師権限がありません');s.status='drawing';s.used=[];s.topic=null;s.revealed=false;s.results=[];s.people.forEach(x=>x.number=null)}
else throw Error('操作が不明です');save_(sh,row,s);return{ok:true}
}finally{l.releaseLock()}}
function sheet_(){let ss=SpreadsheetApp.getActiveSpreadsheet(),sh=ss.getSheetByName(SHEET);if(!sh){sh=ss.insertSheet(SHEET);sh.appendRow(['room','state_json','updated_at'])}return sh}
function save_(sh,r,s){sh.getRange(r,2).setValue(JSON.stringify(s));sh.getRange(r,3).setValue(new Date())}
function topics_(){return [
['介護の仕事の魅力・やりがい','介護の仕事をして嬉しかったこと'],['介護の仕事の魅力・やりがい','介護の仕事でやりがいを感じる瞬間'],['介護の仕事の魅力・やりがい','利用者から言われて嬉しかった言葉'],['介護の仕事の魅力・やりがい','介護の仕事を続けたいと思える理由'],['介護の仕事の魅力・やりがい','介護の仕事をして良かったと思うこと'],
['介護の大変さ・難しさ','介護の仕事で大変だと思うこと'],['介護の大変さ・難しさ','介護の仕事で難しいと感じること'],['介護の大変さ・難しさ','介護の現場でストレスを感じること'],['介護の大変さ・難しさ','対応に悩むことが多い場面'],['介護の大変さ・難しさ','介護職が負担に感じやすいこと'],
['介護職に必要な能力・専門性','介護現場で必要な能力'],['介護職に必要な能力・専門性','介護職に最も必要だと思う知識'],['介護職に必要な能力・専門性','良い介護職に共通する特徴'],['介護職に必要な能力・専門性','利用者の気持ちを理解するために必要なこと'],['介護職に必要な能力・専門性','介護職として成長するために必要なこと'],
['人間関係・チームワーク','一緒に働きたい職員'],['人間関係・チームワーク','仕事中に言われてテンションが上がる言葉'],['人間関係・チームワーク','信頼できる職員の特徴'],['人間関係・チームワーク','良いチームに必要なもの'],['人間関係・チームワーク','職場で大切にしたい人間関係'],
['仕事に対する価値観','仕事で最も大切にしたいこと'],['仕事に対する価値観','働くうえで譲れないもの'],['仕事に対する価値観','理想の職場に必要なもの'],['仕事に対する価値観','仕事ができる人に共通すること'],['仕事に対する価値観','仕事を頑張ろうと思える瞬間'],
['介護・福祉の未来','これからの介護に必要なもの'],['介護・福祉の未来','介護職のイメージを良くするために必要なこと'],['介護・福祉の未来','介護現場でICTや機械に任せたいこと'],['介護・福祉の未来','これからの介護職に求められる役割'],['介護・福祉の未来','介護の仕事で将来に残していきたいもの']
] }