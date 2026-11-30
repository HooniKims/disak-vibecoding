const fs=require('fs'),ts=require('../../happy-ai-platform/node_modules/typescript');
const base='happy-ai-platform/',out='_tasks/윤문_1113_검토/';
const files=['src/v3/DeckMaker.tsx','src/v3/DeckSlide.tsx','src/v3/deck-view.ts','src/v3/deck-templates.ts','src/v3/deck-state.ts','src/v3/deck.ts','worker/ai-help.ts','src/v3/resume-kit.ts'];
const rows=[];fs.mkdirSync(out+'before',{recursive:true});
for(const file of files){const s=fs.readFileSync(base+file,'utf8');fs.writeFileSync(out+'before/'+file.split('/').at(-1),s);const source=ts.createSourceFile(file,s,ts.ScriptTarget.Latest,true,file.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
function walk(n){if(file.endsWith('resume-kit.ts')&&n.parent===source&&(!ts.isVariableStatement(n)||!n.getText(source).includes('resumeCopy')))return;if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='deckTitles')return;if(file.endsWith('resume-kit.ts')&&ts.isPropertyAssignment(n)&&!['ideasPreview','orderElsewhere'].includes(n.name.getText(source)))return;
if(file==='worker/ai-help.ts'&&n.parent===source&&(!ts.isFunctionDeclaration(n)||n.name?.text!=='deckHelp'))return;
if(ts.isStringLiteral(n)||ts.isNoSubstitutionTemplateLiteral(n)||ts.isTemplateExpression(n)||ts.isJsxText(n)){const text=ts.isTemplateExpression(n)?n.getText(source).slice(1,-1):n.text.trim();if(/[가-힣]/.test(text)&&!text.includes('https://'))rows.push({file,line:source.getLineAndCharacterOfPosition(n.getStart(source)).line+1,text});if(ts.isTemplateExpression(n))return;}ts.forEachChild(n,walk)}walk(source)}
fs.writeFileSync(out+'corpus.json',JSON.stringify(rows,null,2));fs.writeFileSync(out+'01_input.txt',rows.map(x=>x.text).join('\n'));console.log(rows.length);
