const task=await taskSpace(59),page=task.page('p1');
await page.cdp('Emulation.setDeviceMetricsOverride',{width:1200,height:1420,deviceScaleFactor:1,mobile:false});
const root='/Volumes/exDisk/AI-Work/261019_디싹_바이브코딩/_tasks/발표자료_템플릿/';
for(const id of ['red','note','chalk','night','mint','news','poster','block','peach','chip']){
 await page.goto('file://'+root+'미리보기.html?id='+id);
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll('.slide')].map(el=>new Promise(resolve=>{const im=new Image();im.onload=resolve;im.onerror=resolve;im.src=getComputedStyle(el).backgroundImage.slice(5,-2)})))});
 await page.screenshot({path:root+'미리보기_'+id+'.png'});
 console.log(id);
}
