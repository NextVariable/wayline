const enc = new TextEncoder();
export async function openVault(env,path){
  if(!env.BUCKET || !/^[a-f0-9]{64}$/i.test(env.WAYLINE_VAULT_KEY??"")) throw Error("storage");
  const key=await crypto.subtle.importKey("raw",Uint8Array.from(env.WAYLINE_VAULT_KEY.match(/../g),b=>parseInt(b,16)),"AES-GCM",false,["encrypt","decrypt"]);
  const file="r3/"+path, additionalData=enc.encode(file);
  const obj=await env.BUCKET.get(file);
  let etag=obj?.etag,data={flows:{},sessions:{},connections:{}};
  if(obj){
    const bytes=new Uint8Array(await obj.arrayBuffer());
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData},key,bytes.slice(12));
    data=JSON.parse(new TextDecoder().decode(plain))
  }
  return {data,async save(){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const plain=enc.encode(JSON.stringify(data));
    const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData},key,plain);
    const bin=new Uint8Array(12+bytes.byteLength);
    bin.set(iv);bin.set(new Uint8Array(bytes),12);
    const result=await env.BUCKET.put(file,bin,{onlyIf:etag?{etagMatches:etag}:{etagDoesNotMatch:"*"}});
    if(!result) throw Object.assign(Error("数据已更新，请刷新后重试"),{status:409});
    etag=result.etag;
  }};
}
