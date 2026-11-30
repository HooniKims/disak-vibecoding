export const DEFAULT_SITES_API='https://alluser.kr';
export const MAX_SITE_BYTES=20*1024*1024;
export const MAX_SITE_FILES=300;
const reserved=new Set(['_api','_upload','admin','api','assets','static','www','favicon.ico','robots.txt','upload','uploads','login','logout','auth','data','sites','health','healthz','index.html']);
export type StudentSite={slug:string;url:string;fixed?:string[];missing?:string[]};
export type SiteFile=File & {webkitRelativePath?:string};
export class SitesError extends Error {
  constructor(message:string,readonly status=0,readonly retryAfterMs=3000){super(message);this.name='SitesError'}
}
export const UPLOAD_WAIT_MESSAGE='친구들 파일을 차례로 올리고 있어요. 조금만 기다려요.';
export function retryAfterMs(value:string|null,now=Date.now()){
  if(value===null||!value.trim())return 3000;
  if(!/^\d+$/.test(value.trim())&&!/[a-z]/i.test(value))return 3000;
  const delay=/^\d+$/.test(value.trim())?Number(value)*1000:Date.parse(value)-now;
  return Number.isFinite(delay)&&delay<=2_147_483_647?Math.max(0,delay):3000;
}
export const normalizeSlug=(slug:string)=>slug.trim().normalize('NFC').toLowerCase();
export function slugError(slug:string){
  slug=normalizeSlug(slug);
  const current=/^[가-힣a-z0-9][가-힣a-z0-9-]{0,18}[가-힣a-z0-9]$/.test(slug);
  const legacy=/^[a-z0-9][a-z0-9-]{2,29}$/.test(slug);
  if(!current&&!legacy)return '한글·영어 소문자·숫자·-로 2~20글자를 적어요. 띄어쓰기와 처음·끝의 -는 쓸 수 없어요. 기존 영어 주소는 3~30글자 규칙도 사용할 수 있어요.';
  if(reserved.has(slug))return '이 이름은 사용할 수 없어요. 다른 주소 이름을 적어요.';
  return '';
}
export const siteAddress=(slug:string)=>`${DEFAULT_SITES_API}/${normalizeSlug(slug)}/`;
export async function copySiteLink(url:string,link:HTMLElement){
  try{
    await navigator.clipboard.writeText(url);
    return true;
  }catch{
    const selection=link.ownerDocument.getSelection();
    if(selection){
      const range=link.ownerDocument.createRange();
      range.selectNodeContents(link);
      selection.removeAllRanges();selection.addRange(range);
    }
    return false;
  }
}
export const filePath=(file:SiteFile)=>file.webkitRelativePath||file.name;
export function validateSiteFiles(files:readonly SiteFile[]){
  if(!files.length)return '웹페이지 파일이나 폴더, zip 파일을 골라요.';
  if(files.length>MAX_SITE_FILES)return '파일은 300개까지 올릴 수 있어요. 쓰지 않는 파일을 빼고 다시 골라요.';
  if(files.reduce((sum,file)=>sum+file.size,0)>MAX_SITE_BYTES)return '파일 전체 크기는 20MB까지예요. 큰 사진이나 동영상의 크기를 줄여요.';
  const paths=files.map(filePath);
  if(paths.some(path=>!path||path.startsWith('/')||path.includes('\\')||path.includes(':')||path.includes('\0')||path.split('/').some(part=>!part||part==='.'||part==='..')))
    return '파일 위치를 확인해요. 웹페이지 파일을 한 폴더에 모아 다시 골라요.';
  // The server unpacks zips, skips files a page cannot use and picks the first page, so only real blockers stop here.
  return '';
}
function failureMessage(status:number,body:unknown){
  // Interpret known errors without displaying raw server diagnostics or tokens.
  const data=body as {error?:unknown;message?:unknown;code?:unknown}|null;
  const hint=[data?.code,data?.error,data?.message].filter(v=>typeof v==='string').join(' ').toLowerCase();
  if(status===401||status===403)return '수업 로그인을 확인해요. 창을 닫고 수업에 다시 들어온 뒤 올려요.';
  if(status===409)return '이미 쓰고 있는 주소예요. 내 주소가 있는지 확인하고, 처음 올린다면 다른 이름을 적어요.';
  if(status===413||/20\s?mb|size|크기|용량/.test(hint))return '파일을 합쳐 20MB까지 올릴 수 있어요. 큰 사진이나 동영상을 줄여요.';
  if(status===429)return '여러 번 올렸어요. 1분 뒤에 다시 올려요.';
  if(status>=500)return '지금은 웹페이지를 올릴 수 없어요. 잠시 뒤 다시 해요. 계속 안 되면 선생님께 알려요.';
  if(/html 파일 하나로/.test(hint))return "이 파일들은 바로 열 수 없어요. ChatGPT에게 'HTML 파일 하나로 만들어 줘'라고 부탁한 뒤 다시 올려요.";
  if(/zip으로 다시 묶어/.test(hint))return '압축 파일은 zip으로 다시 묶어 올려요.';
  if(/index/.test(hint))return 'index.html 파일이 꼭 있어야 해요. 첫 화면 파일 이름을 index.html로 바꿔요.';
  if(/300|too_many_files|파일 수/.test(hint))return '파일은 300개까지 올릴 수 있어요. 쓰지 않는 파일을 빼고 다시 골라요.';
  if(/slug|reserved|주소|예약/.test(hint))return '주소 이름을 확인해요. 한글·영어 소문자·숫자·-로 다른 이름을 적어요.';
  if(/path|symlink|경로|심볼릭/.test(hint))return '파일 위치를 확인해요. 웹페이지 파일을 한 폴더에 모아 다시 골라요.';
  if(/extension|file_type|확장자/.test(hint))return '웹페이지에 쓰는 HTML·CSS·JS·사진 등의 파일만 남기고 다시 골라요.';
  if(/zip|압축/.test(hint))return 'zip 파일을 열 수 없어요. 폴더를 다시 압축하거나 폴더 선택으로 올려요.';
  return '주소와 파일을 확인하고 다시 올려요. 계속 안 되면 선생님께 알려요.';
}
export function sitesMessage(error:unknown){
  return error instanceof SitesError?error.message:'연결을 확인하고 다시 해요. 계속 안 되면 선생님께 알려요.';
}
export interface SitesClient {
  me(signal?:AbortSignal):Promise<StudentSite|null>;
  check(slug:string,signal?:AbortSignal):Promise<boolean>;
  upload(slug:string,files:readonly SiteFile[],onWaiting?:(waiting:boolean)=>void):Promise<StudentSite>;
}
export class StudentSitesClient implements SitesClient {
  constructor(private api:string=DEFAULT_SITES_API,private getToken:()=>Promise<string|null>){ }
  private endpoint(path:string){
    let base:URL;
    try{base=new URL(this.api||DEFAULT_SITES_API)}catch{throw new SitesError('올릴 곳을 연결하지 못했어요. 선생님께 알려요.')}
    if(base.username||base.password||!(base.protocol==='https:'||(base.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(base.hostname))))
      throw new SitesError('올릴 곳을 연결하지 못했어요. 선생님께 알려요.');
    return new URL(path,base).href;
  }
  private async request(path:string,body?:FormData,signal?:AbortSignal):Promise<unknown>{
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    if(signal?.aborted)cancel();else signal?.addEventListener('abort',cancel,{once:true});
    const timer=setTimeout(cancel,body?240000:10000);
    try{
      const token=await this.getToken();
      if(!token)throw new SitesError('수업 로그인을 확인해요. 창을 닫고 수업에 다시 들어온 뒤 올려요.',401);
      const response=await fetch(this.endpoint(path),{
        method:body?'POST':'GET',headers:{Authorization:`Bearer ${token}`},body,
        credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal
      });
      let data:unknown;
      try{data=await response.json()}catch{
        if(response.ok)throw new SitesError('내 주소를 확인하지 못했어요. 잠시 뒤 다시 확인해요.');
        data=null;
      }
      if(!response.ok)throw new SitesError(failureMessage(response.status,data),response.status,retryAfterMs(response.headers.get('Retry-After')));
      return data;
    }catch(error){
      if(signal?.aborted)throw new DOMException('Aborted','AbortError');
      if(error instanceof SitesError)throw error;
      throw new SitesError('연결을 확인하고 다시 해요. 계속 안 되면 선생님께 알려요.');
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
  }
  private site(data:unknown,expectedSlug?:string):StudentSite{
    const value=data as Partial<StudentSite>|null;
    const input=expectedSlug??value?.slug;
    const slug=typeof input==='string'?normalizeSlug(input):'';
    if(slugError(slug)||value?.url!==siteAddress(slug))
      throw new SitesError('내 주소를 확인하지 못했어요. 잠시 뒤 내 주소를 다시 확인해요.');
    const notices=(items:unknown,max:number)=>Array.isArray(items)?items.filter((line):line is string=>typeof line==='string').slice(0,max):[];
    return {slug,url:value.url,...value.fixed!==undefined?{fixed:notices(value.fixed,12)}:{},...value.missing!==undefined?{missing:notices(value.missing,8)}:{}};
  }
  async me(signal?:AbortSignal){
    const data=await this.request('/_api/me',undefined,signal);
    if(data===null||(typeof data==='object'&&data!==null&&'slug' in data&&data.slug===null))return null;
    return this.site(data);
  }
  async check(slug:string,signal?:AbortSignal){
    slug=normalizeSlug(slug);
    const error=slugError(slug);if(error)throw new SitesError(error);
    const data=await this.request(`/_api/check?slug=${encodeURIComponent(slug)}`,undefined,signal) as {available?:unknown}|null;
    if(typeof data?.available!=='boolean')throw new SitesError('주소를 확인하지 못했어요. 잠시 뒤 다시 확인해요.');
    return data.available;
  }
  async upload(slug:string,files:readonly SiteFile[],onWaiting?:(waiting:boolean)=>void){
    slug=normalizeSlug(slug);
    const error=slugError(slug)||validateSiteFiles(files);if(error)throw new SitesError(error);
    const form=new FormData();form.append('slug',slug);
    for(const file of files)form.append('files',file,filePath(file));
    try{
      for(let retries=0;;retries++){
        try{return this.site(await this.request('/_api/upload',form),slug)}
        catch(error){
          if(!(error instanceof SitesError)||error.status!==503||retries>=3)throw error;
          onWaiting?.(true);
          await new Promise<void>(resolve=>setTimeout(resolve,error.retryAfterMs));
          onWaiting?.(false);
        }
      }
    }finally{onWaiting?.(false)}
  }
}

/** Capture entries synchronously inside the drop event; directory readers return batches. */
export async function droppedSiteFiles(transfer:DataTransfer):Promise<SiteFile[]>{
  const items=Array.from(transfer.items||[]).filter(item=>item.kind==='file');
  const entries=items.map(item=>({entry:item.webkitGetAsEntry?.(),file:item.getAsFile()}));
  const fallback=Array.from(transfer.files);
  const found:SiteFile[]=[];
  let bytes=0;
  function add(file:File,name:string){
    bytes+=file.size;
    if(found.length>=MAX_SITE_FILES||bytes>MAX_SITE_BYTES)throw new SitesError('파일은 합계 20MB, 300개까지 올릴 수 있어요. 파일을 줄여요.');
    const copy=new File([file],file.name,{type:file.type,lastModified:file.lastModified});
    Object.defineProperty(copy,'webkitRelativePath',{value:name});found.push(copy);
  }
  async function walk(entry:FileSystemEntry):Promise<void>{
    if(entry.isFile){const file=await new Promise<File>((resolve,reject)=>(entry as FileSystemFileEntry).file(resolve,reject));add(file,entry.fullPath.replace(/^\//,''));return;}
    if(!entry.isDirectory)return;
    const reader=(entry as FileSystemDirectoryEntry).createReader();
    for(;;){const children=await new Promise<FileSystemEntry[]>((resolve,reject)=>reader.readEntries(resolve,reject));if(!children.length)break;for(const child of children)await walk(child);}
  }
  if(entries.length){for(const {entry,file} of entries){if(entry)await walk(entry);else if(file)add(file,file.name);}}
  else for(const file of fallback)add(file,file.name);
  return found;
}
