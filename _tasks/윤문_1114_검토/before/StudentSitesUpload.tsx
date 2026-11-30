import {useEffect,useId,useRef,useState,type FormEvent} from 'react';
import {FreshSiteLink} from './FreshSiteLink';
import {UPLOAD_WAIT_MESSAGE,copySiteLink,droppedSiteFiles,filePath,normalizeSlug,siteAddress,sitesMessage,slugError,validateSiteFiles,type SiteFile,type SitesClient,type StudentSite} from './student-sites';

export function StudentSiteUploadProgress({waiting}:{waiting:boolean}){
  return <p role="status">{waiting?UPLOAD_WAIT_MESSAGE:'파일을 보내고 있어요. 이 창을 그대로 두고 잠시 기다려요.'}</p>;
}

export function StudentSiteResult({site,published}:{site:StudentSite;published:boolean}){
  const link=useRef<HTMLAnchorElement>(null);
  const [copyState,setCopyState]=useState<'idle'|'copied'|'selected'>('idle');
  useEffect(()=>{
    if(copyState!=='copied')return;
    const timer=setTimeout(()=>setCopyState('idle'),2000);
    return()=>clearTimeout(timer);
  },[copyState]);
  async function copy(){
    if(!link.current)return;
    setCopyState(await copySiteLink(site.url,link.current)?'copied':'selected');
  }
  return <section className={`sites-result ${published?'sites-published':''}`} aria-label="내 웹페이지 주소" aria-live="polite">
    <p>{published?'올렸어요! 내 웹페이지를 열어 봐요.':'내 웹페이지 주소예요.'}</p>
    {published&&(['fixed','missing'] as const).map(key=>site[key]?.length?<div key={key}><h3>{key==='fixed'?'자동으로 고친 것':'찾지 못한 파일'}</h3><ul>{site[key]!.map((line,i)=><li key={i}>{line}</li>)}</ul></div>:null)}
    <a ref={link} className="sites-big-link" href={site.url} target="_blank" rel="noopener noreferrer">{site.url}</a>
    <div className="sites-result-actions">
      <FreshSiteLink className="v3-primary sites-open" href={site.url}>새로 올린 페이지 열기</FreshSiteLink>
      <button type="button" onClick={()=>void copy()}>{copyState==='copied'?'복사했어요':'링크 복사'}</button>
    </div>
    {copyState==='selected'&&<p className="sites-copy-help" role="status">링크를 선택해서 복사해요.</p>}
  </section>;
}

/** One optional entry point. Closing the dialog leaves the classroom mounted. */
export function StudentSitesUpload({client,onPublished}:{client:SitesClient;onPublished?:(site:StudentSite)=>Promise<void>}){
  const [open,setOpen]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  return <><button ref={trigger} type="button" onClick={()=>setOpen(true)}>내 웹페이지 올리기</button>
    {open&&<StudentSitesDialog client={client} onPublished={onPublished} onDismiss={()=>{setOpen(false);trigger.current?.focus()}}/>}</>;
}

export function StudentSitesDialog({client,onDismiss,onPublished}:{client:SitesClient;onDismiss:()=>void;onPublished?:(site:StudentSite)=>Promise<void>}){
  const dialog=useRef<HTMLDialogElement>(null),busy=useRef(false);
  const folderInput=useRef<HTMLInputElement>(null),zipInput=useRef<HTMLInputElement>(null),filesInput=useRef<HTMLInputElement>(null);
  const titleId=useId(),slugId=useId(),statusId=useId();
  const [mine,setMine]=useState<StudentSite|null>(null),[loaded,setLoaded]=useState(false);
  const [loadError,setLoadError]=useState(''),[loadAttempt,setLoadAttempt]=useState(0);
  const [slug,setSlug]=useState(''),[files,setFiles]=useState<SiteFile[]>([]);
  const normalizedSlug=normalizeSlug(slug);
  const [fileVersion,setFileVersion]=useState(0),[fileError,setFileError]=useState('');
  const [pending,setPending]=useState(false),[published,setPublished]=useState(false),[error,setError]=useState('');
  const [waiting,setWaiting]=useState(false),[reading,setReading]=useState(false);
  const [checkAttempt,setCheckAttempt]=useState(0);
  const [availability,setAvailability]=useState<{slug:string;state:'checking'|'available'|'taken'|'error';message:string}>({slug:'',state:'checking',message:''});

  useEffect(()=>{dialog.current?.showModal()},[]);
  useEffect(()=>{
    const controller=new AbortController();setLoaded(false);setLoadError('');
    void client.me(controller.signal).then(site=>{
      if(controller.signal.aborted)return;
      setMine(site);if(site)setSlug(site.slug);setLoaded(true);
    }).catch(e=>{if(!controller.signal.aborted)setLoadError(sitesMessage(e))});
    return()=>controller.abort();
  },[client,loadAttempt]);
  useEffect(()=>{
    if(!loaded||mine||slugError(normalizedSlug))return;
    const controller=new AbortController();
    setAvailability({slug:normalizedSlug,state:'checking',message:'이 이름을 쓸 수 있는지 확인해요…'});
    const timer=setTimeout(()=>{
      void client.check(normalizedSlug,controller.signal).then(available=>{
        if(!controller.signal.aborted)setAvailability({slug:normalizedSlug,state:available?'available':'taken',message:available?'쓸 수 있는 주소 이름이에요.':'이 이름은 사용할 수 없어요. 다른 이름을 적어요.'});
      }).catch(e=>{if(!controller.signal.aborted)setAvailability({slug:normalizedSlug,state:'error',message:sitesMessage(e)})});
    },350);
    return()=>{clearTimeout(timer);controller.abort()};
  },[client,loaded,mine,normalizedSlug,checkAttempt]);

  const validSlug=slugError(slug);
  const checked=availability.slug===normalizedSlug;
  const canUpload=loaded&&!pending&&!reading&&!validSlug&&files.length>0&&!fileError&&!!(mine||(checked&&availability.state==='available'));
  const addressMessage=mine?'내 주소예요. 다시 올려도 주소는 같아요.':slug?validSlug||(checked?availability.message:'이 이름을 쓸 수 있는지 확인해요…'):'한글·영어 소문자·숫자·-로 2~20글자를 적어요. 띄어쓰기는 쓸 수 없어요.';
  function selectFiles(list:FileList|SiteFile[]|null,kind:'folder'|'zip'|'files'|'drop'){
    const selected=[...files,...Array.from(list||[])];if(!selected.length)return;
    for(const [name,input] of [['folder',folderInput.current],['zip',zipInput.current],['files',filesInput.current]] as const)if(name!==kind&&input)input.value='';
    setFiles(selected);setFileError(validateSiteFiles(selected));setError('');setPublished(false);
  }
  async function submit(event:FormEvent){
    event.preventDefault();if(busy.current||!canUpload)return;
    busy.current=true;setPending(true);setError('');setPublished(false);
    try{
      const site=await client.upload(mine?.slug||normalizedSlug,files,setWaiting);
      setMine(site);setSlug(site.slug);setPublished(true);setFiles([]);setFileError('');setFileVersion(v=>v+1);
      if(onPublished)try{await onPublished(site)}catch{setError('웹페이지는 올렸지만 선생님 화면에 주소가 저장되지 않았어요. 주소를 복사해 선생님께 알려 주세요.')}
    }catch(e){
      setError(sitesMessage(e));
      // A lost response can follow a completed upload. Recover ownership before retry.
      try{const site=await client.me();if(site){setMine(site);setSlug(site.slug)}}catch{/* Keep the selected files and safe error so the student can retry. */}
      setCheckAttempt(v=>v+1);
    }finally{busy.current=false;setPending(false);setWaiting(false)}
  }
  return <dialog ref={dialog} className="v3 student-sites-dialog" aria-labelledby={titleId}
    onCancel={event=>{if(busy.current)event.preventDefault()}} onClose={onDismiss}>
    <div className="sites-heading"><div><p className="sites-eyebrow">내가 만든 것을 세상으로</p><h2 id={titleId}>내 웹페이지 올리기</h2></div>
      <button type="button" autoFocus disabled={pending} onClick={()=>dialog.current?.close()}>닫기</button></div>
    <p className="sites-intro">만든 파일을 올리고 내 주소로 열어 봐요.</p>
    {!loaded&&<div role="status" className="sites-notice">{loadError||'전에 올린 웹페이지가 있는지 확인해요…'}
      {loadError&&<button type="button" onClick={()=>setLoadAttempt(v=>v+1)}>내 주소 다시 확인하기</button>}</div>}
    {loaded&&<>
      {mine&&<StudentSiteResult key={mine.url} site={mine} published={published}/>}
      <form onSubmit={submit} aria-busy={pending}>
        <fieldset disabled={pending||reading}>
          <label htmlFor={slugId}>주소 이름</label>
          <input id={slugId} value={slug} readOnly={!!mine} autoCapitalize="none" autoCorrect="off" spellCheck={false}
            placeholder="예: 민수의게임 또는 my-game" aria-describedby={statusId} aria-invalid={!!slug&&!!validSlug}
            onBlur={()=>setSlug(normalizedSlug)}
            onChange={e=>{setSlug(e.target.value);setError('')}}/>
          {!mine&&<p className="sites-address-preview">{slug?siteAddress(slug).replace('https://',''):'alluser.kr/내-주소-이름/'}</p>}
          <p id={statusId} className="sites-address-status" role="status">{addressMessage}</p>
          {!mine&&checked&&availability.state==='error'&&!validSlug&&<button type="button" onClick={()=>setCheckAttempt(v=>v+1)}>주소 다시 확인하기</button>}
          <div className="sites-drop-zone" onDragOver={event=>{event.preventDefault();if(!pending)event.dataTransfer.dropEffect='copy'}} onDrop={event=>{event.preventDefault();if(!pending&&!reading){setReading(true);void droppedSiteFiles(event.dataTransfer).then(list=>selectFiles(list,'drop')).catch(e=>setFileError(sitesMessage(e))).finally(()=>setReading(false))}}}><p>파일을 여기에 끌어다 놓아요. 여러 개를 함께 놓아도 돼요.</p><label>파일 찾기<input key={`files-${fileVersion}`} ref={filesInput} type="file" multiple onChange={e=>selectFiles(e.target.files,'files')}/></label></div>
          <div className="sites-file-pickers" key={fileVersion}>
            <label>폴더 선택<input ref={folderInput} type="file" multiple {...{webkitdirectory:''}} onChange={e=>selectFiles(e.target.files,'folder')}/></label>
            <span className="sites-or">또는</span>
            <label>zip 파일 선택<input ref={zipInput} type="file" accept=".zip,application/zip" onChange={e=>selectFiles(e.target.files,'zip')}/></label>
          </div>
          <p className="sites-file-help">ChatGPT가 만든 파일을 모두 골라요. 폴더나 zip, 낱개 파일을 함께 골라도 돼요. 첫 화면으로 쓸 파일은 알아서 찾아요. 파일은 300개까지, 전체 크기는 20MB까지 올릴 수 있어요.</p>
          {reading&&<p role="status">폴더 안의 파일을 읽고 있어요.</p>}
          {files.length>0&&<div className="sites-selection" role="status"><strong>{files.length}개 선택 · {(files.reduce((n,f)=>n+f.size,0)/1024/1024).toFixed(2)}MB</strong>
            <span>{files.length===1?filePath(files[0]):files.map(filePath).join(' · ')}</span>
            <button type="button" onClick={()=>{setFiles([]);setFileError('');setFileVersion(v=>v+1)}}>선택 지우기</button></div>}
          {fileError&&<p className="sites-error" role="alert">{fileError}</p>}
          {error&&<p className="sites-error" role="alert">{error}</p>}
          {mine&&<p className="sites-file-help">다시 올리면 같은 주소의 내용이 새 파일로 바뀌어요.</p>}
          <button className="v3-primary sites-submit" type="submit" disabled={!canUpload}>{pending?'올리는 중이에요…':mine?'다시 올리기':'올리기'}</button>
          {pending&&<StudentSiteUploadProgress waiting={waiting}/>}
        </fieldset>
      </form>
    </>}
  </dialog>;
}
