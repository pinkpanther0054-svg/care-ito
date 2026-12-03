exports.handler=async(event)=>{
 const url=process.env.GAS_WEB_APP_URL;
 if(!url)return{statusCode:500,headers:{'Content-Type':'application/json'},body:JSON.stringify({ok:false,error:'GAS_WEB_APP_URLが未設定です'})};
 if(event.httpMethod!=='POST')return{statusCode:405,body:'Method Not Allowed'};
 try{const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:event.body||'{}',redirect:'follow'});const b=await r.text();return{statusCode:r.ok?200:502,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'},body:b}}
 catch(e){return{statusCode:502,headers:{'Content-Type':'application/json'},body:JSON.stringify({ok:false,error:'GAS通信エラー'})}}
};