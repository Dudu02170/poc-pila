import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Key } from 'selenium-webdriver';
import { scenario, assert, until } from './support.js';
async function guest(p) { await p.open(); await p.click('#btVisitante'); await p.element('#orc'); }
async function plan(p) { await guest(p); await p.element('#orc'); }
scenario('rota protegida exige sessao', async p => {
  await p.open('/index.html#/casa/cesta');
  await p.element('#formEntrar');
  assert.match(await p.driver.getCurrentUrl(),/#\/entrar$/);
});
scenario('login com email invalido informa erro', async p => {
  await p.open(); await p.fill('#eEmail','invalido'); await p.click('#btEntrar');
  await p.waitText('#recEntrar','Digite um e-mail válido.');
});
scenario('cadastro rejeita confirmacao de senha divergente', async p => {
  await p.open(); await p.click('#abaCriar');
  for (const [id,value] of Object.entries({cNome:'Pessoa QA',cEmail:'qa@example.test',cSenha:'Senha123',cSenha2:'Outra123'})) await p.fill('#'+id,value);
  await p.click('#btCriar');
  await p.waitText('#recCriar','As duas senhas não são iguais.');
});
scenario('visitante acessa planejamento sem criar conta', async p => {
  await plan(p); assert.match(await p.driver.getCurrentUrl(),/#\/casa\/plano$/);
  assert.equal(await (await p.element('#btMontar')).isEnabled(),false);
});
scenario('orcamento abaixo do minimo impede montar cesta', async p => {
  await plan(p); await p.fill('#orc','1');
  await p.waitText('#recOrc','Abaixo do mínimo possível');
  assert.equal(await (await p.element('#btMontar')).isEnabled(),false);
});
scenario('montar cesta respeita orcamento e permite recarregar', async p => {
  await plan(p); await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');
  await p.click('#btMontar'); await p.element('#catalogo');
  assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);
  const total=Number((await p.text('#bTotal')).replace(/[^0-9,]/g,'').replace(',','.'));
  assert.ok(Number.isFinite(total)&&total>0&&total<=1300,'cesta dentro do orçamento');
  await p.driver.wait(() => p.driver.executeScript(`const saved=JSON.parse(localStorage.getItem('pila.estado.visitante')||'null');return saved?.cesta?.length>0&&saved.orcamento===1300;`),5000,'persistência assíncrona da cesta');
  await p.driver.navigate().refresh(); await p.element('#catalogo');
  const restored=Number((await p.text('#bTotal')).replace(/[^0-9,]/g,'').replace(',','.'));
  assert.equal(restored,total,'recarga preserva o total');
  assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);
});
scenario('sair encerra sessao de visitante', async p => {
  await guest(p); await p.click('#sair'); await p.element('#formEntrar');
  assert.match(await p.driver.getCurrentUrl(),/#\/entrar$/);
});

async function registrationForm(p,email='qa@example.test'){
 await p.open();await p.click('#abaCriar');
 for(const [id,value] of Object.entries({
  cNome:'Pessoa QA',cEmail:email,cSenha:'SenhaQA123!',cSenha2:'SenhaQA123!'
 })) await p.fill('#'+id,value);
}
async function register(p){
 await registrationForm(p,'QA@EXAMPLE.TEST');
 await p.click('#cAceite');await p.click('#btCriar');await p.element('#orc');
}
const localAccounts=p=>p.driver.executeScript("return JSON.parse(localStorage.getItem('pila.contas')||'[]')");
const localSession=p=>p.driver.executeScript("return JSON.parse(localStorage.getItem('pila.sessao')||'null')");
scenario('cadastro valido permite sair e autenticar novamente sem duplicar conta',async p=>{
 await register(p);
 const accounts=await localAccounts(p);
 assert.equal(accounts.length,1);
 assert.equal(accounts[0].email,'qa@example.test');
 assert.equal(accounts[0].nome,'Pessoa QA');
 assert.equal(await localSession(p),accounts[0].id);
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');
 assert.equal(await localSession(p),null);
 await p.fill('#eEmail','QA@EXAMPLE.TEST');await p.fill('#eSenha','Errada123!');
 await p.click('#btEntrar');await p.waitText('#recEntrar','E-mail ou senha não confere.');
 assert.equal(await localSession(p),null,'senha incorreta não deve abrir sessão');
 assert.match(await p.driver.getCurrentUrl(),/#\/entrar$/);
 await p.fill('#eSenha','SenhaQA123!');
 if(!(await (await p.element('#lembrar')).isSelected())) await p.click('#lembrar');
 await p.click('#btEntrar');await p.element('#orc');
 assert.equal(await localSession(p),accounts[0].id);
 assert.deepEqual(await localAccounts(p),accounts,'login não deve modificar o cadastro');
 await p.driver.navigate().refresh();await p.element('#orc');
 assert.equal(await localSession(p),accounts[0].id,'sessão lembrada deve sobreviver à recarga');
});
scenario('cadastro duplicado normaliza maiusculas sem sobrescrever a conta',async p=>{
 await register(p);
 const accounts=await localAccounts(p);
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');await p.click('#abaCriar');
 for(const [id,value] of Object.entries({
  cNome:'Outra Pessoa QA',cEmail:'Qa@Example.Test',cSenha:'OutraSenha123!',cSenha2:'OutraSenha123!'
 })) await p.fill('#'+id,value);
 await p.click('#cAceite');await p.click('#btCriar');
 await p.waitText('#recCriar','Já existe uma conta com esse e-mail.');
 assert.deepEqual(await localAccounts(p),accounts,'duplicata não deve alterar a conta original');
 assert.equal(await localSession(p),null);
 assert.match(await p.driver.getCurrentUrl(),/#\/entrar$/);
});
scenario('cadastro sem aceite dos termos nao grava conta nem sessao',async p=>{
 await registrationForm(p);
 await p.click('#btCriar');
 await p.waitText('#recCriar','Você precisa aceitar os termos para continuar.');
 assert.deepEqual(await localAccounts(p),[]);
 assert.equal(await localSession(p),null);
 assert.equal(await (await p.element('#formCriar')).isDisplayed(),true);
});

const savedGuestBasket=p=>p.driver.executeScript("return JSON.parse(localStorage.getItem('pila.estado.visitante')||'null')");
const visibleBasket=p=>p.driver.executeScript(`return Array.from(document.querySelectorAll('#catalogo .item.escolhido'),item=>({
 g:item.querySelector('[data-mais]').dataset.mais,
 name:item.querySelector('.nome').textContent,
 price:item.querySelector('.preco').textContent,
 qtd:Number(item.querySelector('.n').textContent)
}))`);
scenario('alterar quantidade preserva todos os itens e valores apos recarregar',async p=>{
 await plan(p);await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');
 await p.click('#btMontar');await p.element('#catalogo');
 await p.driver.wait(async()=>{const saved=await savedGuestBasket(p);return saved?.cesta?.length>0&&saved.orcamento===1300;},
 5000,'persistência inicial da cesta');
 const before=await savedGuestBasket(p),displayed=await visibleBasket(p);
 assert.ok(displayed.length>0,'cesta inicial deve ter produtos visíveis');
 const target=displayed[0],quantity=target.qtd+1;
 assert.equal(before.cesta.find(i=>i.g===target.g).qtd,target.qtd);
 const totalBefore=Number((await p.text('#bTotal')).replace(/[^0-9,]/g,'').replace(',','.'));
 const unitPrice=Number(target.price.replace(/[^0-9,]/g,'').replace(',','.'));
 await p.click('#catalogo [data-mais="'+target.g+'"]');
 await p.driver.wait(async()=>{const saved=await savedGuestBasket(p);return saved?.cesta?.find(i=>i.g===target.g)?.qtd===quantity;},
 5000,'quantidade editada deve ser persistida antes da recarga');
 const edited=await savedGuestBasket(p);
 assert.equal(edited.cesta.length,before.cesta.length,'incrementar não deve duplicar o produto');
 assert.equal(edited.cesta.find(i=>i.g===target.g).qtd,quantity);
 assert.deepEqual(edited.cesta.filter(i=>i.g!==target.g),before.cesta.filter(i=>i.g!==target.g),
  'alterar um produto não deve mudar os demais');
 const expected=displayed.map(i=>i.g===target.g?{...i,qtd:quantity}:i);
 assert.deepEqual(await visibleBasket(p),expected,'catálogo deve refletir a edição');
 const editedTotal=Number((await p.text('#bTotal')).replace(/[^0-9,]/g,'').replace(',','.'));
 assert.equal(Math.round(editedTotal*100),Math.round(totalBefore*100)+Math.round(unitPrice*100),
  'uma unidade adicional deve somar exatamente seu preço');
 await p.driver.navigate().refresh();await p.element('#catalogo');
 assert.deepEqual((await savedGuestBasket(p)).cesta,edited.cesta,'armazenamento mantém todos os atributos dos itens');
 assert.deepEqual(await visibleBasket(p),expected,'recarga deve restaurar itens, nomes, preços e quantidades');
 assert.equal(await p.text('#bTotal'), 'R$ '+editedTotal.toFixed(2).replace('.',','));
 assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);
});


async function basket(p){
 await p.element('#orc');await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');
 await p.driver.wait(async()=>!!(await savedGuestBasket(p))?.cesta?.length,5000);
}
const storedState=(p,id)=>p.driver.executeScript('return JSON.parse(localStorage.getItem(arguments[0])||"null")','pila.estado.'+id);
async function afterDebounce(p){await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];setTimeout(done,250)');}
async function quickEditAndLogout(p,g){
 // Two real DOM click handlers in the same task: deterministically before the 120 ms debounce.
 await p.driver.executeScript('document.querySelector("[data-mais="+JSON.stringify(arguments[0])+"]").click();document.getElementById("sair").click()',g);
 await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');await afterDebounce(p);
}
scenario('edicao seguida de saida preserva cesta do visitante sem criar estado anonimo',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),displayed=await visibleBasket(p),target=before.cesta[0];
 await quickEditAndLogout(p,target.g);
 const expected=before.cesta.map(i=>i.g===target.g?{...i,qtd:i.qtd+1,qtdPlena:i.qtd+1}:i),saved=await savedGuestBasket(p);
 assert.deepEqual(saved.cesta,expected);assert.equal(saved.orcamento,before.orcamento);assert.equal(await localSession(p),null);
 assert.equal(await p.driver.executeScript('return localStorage.getItem("pila.estado")'),null);
 await p.click('#btVisitante');await p.element('[data-vai="casa"]');await p.click('[data-vai="casa"]');await p.element('#catalogo');
 assert.deepEqual(await visibleBasket(p),displayed.map(i=>i.g===target.g?{...i,qtd:i.qtd+1}:i));
 assert.deepEqual((await savedGuestBasket(p)).cesta,expected);
});
scenario('sair com edicao pendente grava somente estado da conta e preserva visitante',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);
 await p.click('#sair');await p.element('#formEntrar');await register(p);
 const account=(await localAccounts(p))[0];await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');
 await p.driver.wait(async()=>!!(await storedState(p,account.id))?.cesta?.length,5000);
 const before=await storedState(p,account.id),target=before.cesta[0];
 await quickEditAndLogout(p,target.g);
 const expected=before.cesta.map(i=>i.g===target.g?{...i,qtd:i.qtd+1,qtdPlena:i.qtd+1}:i);
 assert.deepEqual((await storedState(p,account.id)).cesta,expected);assert.deepEqual(await savedGuestBasket(p),visitor);
 assert.equal(await localSession(p),null);assert.equal(await p.driver.executeScript('return localStorage.getItem("pila.estado")'),null);
 await p.fill('#eEmail','qa@example.test');await p.fill('#eSenha','SenhaQA123!');await p.click('#btEntrar');await p.element('[data-vai="casa"]');await p.click('[data-vai="casa"]');await p.element('#catalogo');
 assert.deepEqual((await storedState(p,account.id)).cesta,expected);assert.equal((await visibleBasket(p)).find(i=>i.g===target.g).qtd,target.qtd+1);
});
scenario('recarga imediata depois de editar confirma pendencia antes de trocar documento',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),displayed=await visibleBasket(p),target=before.cesta[0],old=await p.element('#catalogo');
 await p.driver.executeScript('document.querySelector("[data-mais="+JSON.stringify(arguments[0])+"]").click();location.reload()',target.g);
 await p.driver.wait(until.stalenessOf(old),10000);await p.element('#catalogo');
 const expected=before.cesta.map(i=>i.g===target.g?{...i,qtd:i.qtd+1,qtdPlena:i.qtd+1}:i);
 assert.deepEqual((await savedGuestBasket(p)).cesta,expected);assert.deepEqual(await visibleBasket(p),displayed.map(i=>i.g===target.g?{...i,qtd:i.qtd+1}:i));
 assert.equal(await p.driver.executeScript('return localStorage.getItem("pila.estado")'),null);
});

async function centeredClick(p,selector){
 const element=await p.element(selector);
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',element);
 await element.click();
}
async function shoppingForReuse(p){
 await guest(p);await p.click('#dobraPerfil summary');
 await p.click('#v-plano [data-guarda="pessoas"] [data-v="3"]');await p.click('#v-plano [data-guarda="dias"] [data-v="7"]');await p.click('#v-plano [data-guarda="restricoes"] [data-v="gluten"]');
 await basket(p);const bananaBefore=(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd;await p.click('#catalogo [data-mais="banana"]');await p.click('#v-cesta [data-guarda="filtro"] [data-v="barato"]');
 await p.driver.wait(async()=>{const s=await savedGuestBasket(p);return s?.filtro==='barato'&&s.cesta.find(i=>i.g==='banana')?.qtd===bananaBefore+1;},5000);
 const displayed=await visibleBasket(p),plannedTotal=await p.text('#bTotal');
 await p.click('#troca [data-modo="mercado"]');await p.element('#rotaCorpo');
 await p.click('.corredor-atual [data-pega="banana"]');await p.click('.corredor-atual [data-faltou="tomate"]');
 await centeredClick(p,'#dobraBusca summary');await p.fill('#buscaMerc','cafe');await centeredClick(p,'#dobraLista summary');
 await p.click('#bSeguir');await p.element('#bilhete .cod');await p.click('#v-pagar [data-guarda="canal"] [data-v="totem"]');
 await p.driver.wait(async()=>{const s=await savedGuestBasket(p);return !!s?.codigo&&s.canal==='totem'&&s.abreBusca&&s.abreLista&&s.buscaMerc==='cafe';},5000);
 return {before:await savedGuestBasket(p),displayed,plannedTotal};
}
const reusedState=before=>({...before,cesta:before.cesta.map(i=>({...i,pego:false,faltou:false})),codigo:null,corredorAtual:null,abreBusca:false,abreLista:false,buscaMerc:'',aba:'carrinho',modo:'casa'});
scenario('reutiliza lista editada preservando itens perfil valores e liberando nova compra',async p=>{
 const {before,displayed,plannedTotal}=await shoppingForReuse(p),expected=reusedState(before);
 assert.ok(before.cesta.some(i=>i.pego));assert.ok(before.cesta.some(i=>i.faltou));
 await p.click('#reutilizarLista');await p.alert(/produtos, quantidades e orçamento serão mantidos/);await p.element('#catalogo');
 assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await p.text('#bTotal'),plannedTotal);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(await visibleBasket(p),displayed);
 await p.click('#troca [data-modo="mercado"]');await p.waitText('#mercPegos','0 de '+before.cesta.length+' itens');await p.waitText('#mercValor','R$ 0,00');
 assert.equal((await savedGuestBasket(p)).cesta.filter(i=>i.pego||i.faltou).length,0);
 await p.click('#bSeguir');await p.waitText('#bilhete','Você ainda não marcou nenhum item');assert.equal((await savedGuestBasket(p)).codigo,null);
 await p.click('#v-pagar [data-rota="#/mercado/rota"]');await centeredClick(p,'.corredor-atual [data-pega="banana"]');await p.click('#bSeguir');await p.element('#bilhete .cod');
 await p.driver.wait(async()=>!!(await savedGuestBasket(p))?.codigo,5000);assert.match((await savedGuestBasket(p)).codigo,/^PLA-[A-Z2-9]{4}-\d{4}$/);assert.equal((await savedGuestBasket(p)).cesta.filter(i=>i.pego).length,1);
});
scenario('cancelar reutilizacao preserva codigo marcacoes e todos os dados da compra',async p=>{
 const {before}=await shoppingForReuse(p),code=await p.text('#bilhete .cod');
 await p.click('#reutilizarLista');const dialog=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await dialog.getText(),/código anterior serão limpos/);await dialog.dismiss();await afterDebounce(p);
 assert.match(await p.driver.getCurrentUrl(),/#\/mercado\/pagar$/);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await p.text('#bilhete .cod'),code);
});
scenario('comecar nova compra continua limpando cesta depois da confirmacao',async p=>{
 const {before}=await shoppingForReuse(p);await p.click('#novaCompra');await p.alert(/lista atual será apagada/);await p.element('#orc');
 await p.driver.wait(async()=>{const s=await savedGuestBasket(p);return s?.cesta?.length===0&&s.codigo===null;},5000);
 const after=await savedGuestBasket(p);for(const key of ['pessoas','dias','restricoes','extras','filtro','orcamento'])assert.deepEqual(after[key],before[key]);
 assert.deepEqual(after.cesta,[]);assert.equal(after.montada,false);assert.match(await p.driver.getCurrentUrl(),/#\/casa\/plano$/);
});
scenario('conta reutiliza lista sem marcacoes e sem alterar cesta do visitante',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const id=(await localAccounts(p))[0].id;
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);
 await p.click('#troca [data-modo="mercado"]');await p.click('#bSeguir');await p.waitText('#bilhete','Você ainda não marcou nenhum item');
 await p.driver.wait(async()=>(await storedState(p,id))?.modo==='mercado',5000);const before=await storedState(p,id);
 await p.click('#reutilizarLista');await p.alert(/Reutilizar esta lista/);await p.element('#catalogo');assert.deepEqual(await storedState(p,id),reusedState(before));assert.deepEqual(await savedGuestBasket(p),visitor);assert.equal(await localSession(p),id);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await storedState(p,id),reusedState(before));assert.deepEqual(await savedGuestBasket(p),visitor);
});

async function failStateWrites(p,id='visitante'){
 await p.driver.executeScript('const blocked=arguments[0],original=Storage.prototype.setItem;window.__qaStateSetItem=original;Storage.prototype.setItem=function(key,value){if(key===blocked)throw new DOMException("QA quota","QuotaExceededError");return original.call(this,key,value)}','pila.estado.'+id);
}
const restoreStateWrites=p=>p.driver.executeScript('Storage.prototype.setItem=window.__qaStateSetItem');
const savedNoticeHidden=p=>p.driver.wait(()=>p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),5000);
const incrementedBasket=(before,g)=>before.cesta.map(i=>i.g===g?{...i,qtd:i.qtd+1,qtdPlena:i.qtd+1}:i);
scenario('falha ao gravar lista avisa preserva memoria e permite tentar salvar novamente',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),displayed=await visibleBasket(p),target=before.cesta[0];
 await failStateWrites(p);await p.click('#catalogo [data-mais="'+target.g+'"]');await p.waitText('#salvamentoAviso','só na memória desta aba');
 assert.deepEqual(await savedGuestBasket(p),before);assert.deepEqual(await visibleBasket(p),displayed.map(i=>i.g===target.g?{...i,qtd:i.qtd+1}:i));
 await p.click('#salvarNovamente');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.deepEqual(await savedGuestBasket(p),before);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected=incrementedBasket(before,target.g);assert.deepEqual((await savedGuestBasket(p)).cesta,expected);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual((await savedGuestBasket(p)).cesta,expected);assert.deepEqual(await visibleBasket(p),displayed.map(i=>i.g===target.g?{...i,qtd:i.qtd+1}:i));
});
scenario('sair nao descarta edicao nem sessao enquanto lista nao pode ser gravada',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),target=before.cesta[0];await failStateWrites(p);
 await p.driver.executeScript('document.querySelector("[data-mais="+JSON.stringify(arguments[0])+"]").click();document.getElementById("sair").click()',target.g);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');await afterDebounce(p);
 assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);assert.equal(await localSession(p),'visitante');assert.deepEqual(await savedGuestBasket(p),before);assert.equal((await visibleBasket(p)).find(i=>i.g===target.g).qtd,target.qtd+1);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);await p.click('#sair');await p.element('#formEntrar');
 assert.equal(await localSession(p),null);assert.deepEqual((await savedGuestBasket(p)).cesta,incrementedBasket(before,target.g));assert.equal(await p.driver.executeScript('return localStorage.getItem("pila.estado")'),null);
});
scenario('retry grava somente lista da conta sem modificar visitante ou cadastro',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const account=(await localAccounts(p))[0],accounts=await localAccounts(p);
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,account.id))?.cesta?.length,5000);
 const before=await storedState(p,account.id),target=before.cesta[0];await failStateWrites(p,account.id);await p.click('#catalogo [data-mais="'+target.g+'"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.deepEqual(await storedState(p,account.id),before);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);assert.deepEqual((await storedState(p,account.id)).cesta,incrementedBasket(before,target.g));assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),account.id);
});
scenario('reutilizacao com falha informa estado temporario e retry grava a lista reutilizada',async p=>{
 const {before,displayed}=await shoppingForReuse(p);await failStateWrites(p);await p.click('#reutilizarLista');await p.alert(/Reutilizar esta lista/);await p.element('#catalogo');await p.waitText('#salvamentoAviso','só na memória desta aba');
 assert.deepEqual(await savedGuestBasket(p),before);assert.deepEqual(await visibleBasket(p),displayed);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),reusedState(before));
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),reusedState(before));
});
scenario('falha ao remover sessao mantem usuario e informa nova tentativa de sair',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p);
 await p.driver.executeScript('const original=Storage.prototype.removeItem;window.__qaRemoveItem=original;Storage.prototype.removeItem=function(key){if(key==="pila.sessao")throw new DOMException("QA denied","SecurityError");return original.call(this,key)}');
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível encerrar a sessão local');assert.equal(await localSession(p),'visitante');assert.deepEqual(await savedGuestBasket(p),before);assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);assert.equal(await p.driver.executeScript('return document.getElementById("salvarNovamente").hidden'),true);
 await p.driver.executeScript('Storage.prototype.removeItem=window.__qaRemoveItem');await p.click('#sair');await p.element('#formEntrar');assert.equal(await localSession(p),null);assert.deepEqual(await savedGuestBasket(p),before);
});


const guestRaw=p=>p.driver.executeScript('return localStorage.getItem("pila.estado.visitante")');
async function corruptGuest(p,raw){await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',raw);await p.driver.navigate().refresh();await p.element('#orc');await p.waitText('#salvamentoAviso','Não foi possível ler a lista salva');}
async function temporaryBasket(p){await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.waitText('#salvamentoAviso','lista desta aba é temporária');await afterDebounce(p);}
scenario('JSON quebrado bloqueia gravacao e saida sem alterar conteudo antigo',async p=>{
 await guest(p);await basket(p);const raw='{lista antiga QA\n';await corruptGuest(p,raw);await temporaryBasket(p);
 assert.equal(await guestRaw(p),raw);assert.equal(await p.driver.executeScript('return document.getElementById("salvarNovamente").hidden'),true);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias desta aba serão substituídas/);await p.waitText('#salvamentoAviso','Não foi possível ler');assert.equal(await guestRaw(p),raw);
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível ler');assert.equal(await localSession(p),'visitante');assert.equal(await guestRaw(p),raw);assert.match(await p.driver.getCurrentUrl(),/#\/casa\/cesta$/);
});
const invalidStates=[
 ['conteiner em lista',[]],
 ['quantidade textual',{cesta:[{g:'banana',qtd:'2'}]}],
 ['perfil com restricoes invalidas',{cesta:[],restricoes:'gluten'}],
 ['ajuste ativo incompleto',{cesta:[],ajuste:{ativo:true,marcas:1}}]
];
for(const [name,state] of invalidStates)scenario('estado salvo invalido protegido: '+name,async p=>{
 await guest(p);await basket(p);const raw=JSON.stringify(state);await corruptGuest(p,raw);await temporaryBasket(p);assert.equal(await guestRaw(p),raw);
});
scenario('reler dados corrigidos exige confirmar substituicao temporaria e restaura sem gravar',async p=>{
 await guest(p);await basket(p);const initialQuantity=(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd;await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===initialQuantity+1,5000);
 const original=await savedGuestBasket(p),displayed=await visibleBasket(p),raw=await guestRaw(p);await corruptGuest(p,'{corrompido QA');await temporaryBasket(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await centeredClick(p,'#catalogo [data-mais="banana"]');await afterDebounce(p);const temporary=await visibleBasket(p);
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',raw);
 await p.click('#lerNovamente');const a=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await a.getText(),/alterações temporárias/);await a.dismiss();assert.deepEqual(await visibleBasket(p),temporary);assert.equal(await guestRaw(p),raw);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),original);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await guestRaw(p),raw);
});
scenario('falha de leitura da chave preserva dados e recupera lista apos restaurar acesso',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),displayed=await visibleBasket(p),raw=await guestRaw(p);await p.click('#sair');await p.element('#formEntrar');
 await p.driver.executeScript('const original=Storage.prototype.getItem;window.__qaStateGet=original;Storage.prototype.getItem=function(key){if(key==="pila.estado.visitante")throw new DOMException("QA denied","SecurityError");return original.call(this,key)}');
 await p.click('#btVisitante');await p.element('#orc');await p.waitText('#salvamentoAviso','Não foi possível ler');await temporaryBasket(p);
 assert.equal(await p.driver.executeScript('return window.__qaStateGet.call(localStorage,"pila.estado.visitante")'),raw);
 await p.driver.executeScript('Storage.prototype.getItem=window.__qaStateGet');await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),original);assert.deepEqual(await visibleBasket(p),displayed);
});
scenario('estado parcial valido recebe defaults sem descartar metadados existentes',async p=>{
 await guest(p);const state={orcamento:1300,pessoas:3,cesta:[],metadataQA:'Preservar QA'},raw=JSON.stringify(state);await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',raw);await p.driver.navigate().refresh();await p.element('#orc');await savedNoticeHidden(p);assert.equal(await guestRaw(p),raw);
 await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await savedGuestBasket(p))?.cesta?.length,5000);const saved=await savedGuestBasket(p);assert.equal(saved.metadataQA,state.metadataQA);assert.equal(saved.pessoas,3);assert.equal(saved.dias,15);
});


async function downloadedFile(p,button,message,status='#recuperacaoTexto'){
 const before=new Set(await readdir(p.downloadDir));let file;
 await p.click(button);await p.waitText(status,message);
 await p.driver.wait(async()=>{
  for(const name of await readdir(p.downloadDir)){
   if(before.has(name)||!name.endsWith('.json'))continue;
   const path=join(p.downloadDir,name);
   try{await readFile(path,'utf8');file=path;return true;}catch{}
  }
  return false;
 },10000,'arquivo JSON concluído pelo Chrome');return file;
}
async function downloadedInvalidCopy(p,raw){
 const file=await downloadedFile(p,'#copiarListaInvalida','Download solicitado');
 assert.equal(await readFile(file,'utf8'),raw);return file;
}
async function replaceTemporary(p){await p.click('#usarListaTemporaria');await p.alert(/dados anteriores serão descartados/);}
scenario('copia conteudo invalido real e substitui somente com confirmacao preservando trabalho',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),target=original.cesta[0],raw='{lista inválida QA\n';await p.driver.executeScript('localStorage.setItem("qa.outro","Preservar QA")');
 await corruptGuest(p,raw);await temporaryBasket(p);await centeredClick(p,'#catalogo [data-mais="'+target.g+'"]');await afterDebounce(p);const displayed=await visibleBasket(p),file=await downloadedInvalidCopy(p,raw);
 await p.click('#usarListaTemporaria');const a=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await a.getText(),/campos e itens atuais serão mantidos/);await a.dismiss();assert.equal(await guestRaw(p),raw);assert.deepEqual(await visibleBasket(p),displayed);
 await replaceTemporary(p);await savedNoticeHidden(p);const expected={...original,cesta:incrementedBasket(original,target.g)};assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await p.driver.executeScript('return localStorage.getItem("qa.outro")'),'Preservar QA');assert.equal(await localSession(p),'visitante');assert.equal(await readFile(file,'utf8'),raw);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(await visibleBasket(p),displayed);
});
scenario('recuperacao nao oferece descarte quando leitura esta inacessivel',async p=>{
 await guest(p);await basket(p);const raw=await guestRaw(p);await p.click('#sair');await p.element('#formEntrar');
 await p.driver.executeScript('const original=Storage.prototype.getItem;window.__qaRecoveryGet=original;Storage.prototype.getItem=function(key){if(key==="pila.estado.visitante")throw new DOMException("QA denied","SecurityError");return original.call(this,key)}');
 await p.click('#btVisitante');await p.element('#orc');await p.waitText('#salvamentoAviso','Não foi possível ler');
 assert.equal(await p.driver.executeScript('return document.getElementById("copiarListaInvalida").hidden&&document.getElementById("usarListaTemporaria").hidden'),true);
 await p.driver.executeScript('document.getElementById("usarListaTemporaria").click()');assert.equal(await p.driver.executeScript('return window.__qaRecoveryGet.call(localStorage,"pila.estado.visitante")'),raw);
});
scenario('falha ao substituir lista invalida mantem trabalho e dados para tentar novamente',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),raw='{inválido QA';await corruptGuest(p,raw);await temporaryBasket(p);const displayed=await visibleBasket(p);await failStateWrites(p);
 await replaceTemporary(p);await p.waitText('#recuperacaoTexto','Não foi possível substituir');assert.equal(await guestRaw(p),raw);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await localSession(p),'visitante');
 await restoreStateWrites(p);await replaceTemporary(p);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),original);assert.deepEqual(await visibleBasket(p),displayed);
});
scenario('recuperacao antiga recusa substituir dados corrigidos por outra aba',async p=>{
 await guest(p);await basket(p);await corruptGuest(p,'{antigo QA');await temporaryBasket(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await afterDebounce(p);const a=await p.driver.getWindowHandle(),displayed=await visibleBasket(p);
 await p.driver.switchTo().newWindow('tab');await p.open();await p.element('#orc');await temporaryBasket(p);await centeredClick(p,'#catalogo [data-mais="tomate"]');await afterDebounce(p);await replaceTemporary(p);await savedNoticeHidden(p);const current=await savedGuestBasket(p);
 await p.driver.switchTo().window(a);await replaceTemporary(p);await p.waitText('#recuperacaoTexto','Os dados salvos mudaram');assert.deepEqual(await savedGuestBasket(p),current);assert.deepEqual(await visibleBasket(p),displayed);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),current);assert.equal((await visibleBasket(p)).find(i=>i.g==='tomate').qtd,current.cesta.find(i=>i.g==='tomate').qtd);
});
scenario('copia e recuperacao da conta nao incluem nem alteram dados do visitante ou cadastro',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const accounts=await localAccounts(p),id=accounts[0].id,raw='{conta inválida QA';
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);const original=await storedState(p,id);
 await p.driver.executeScript('localStorage.setItem(arguments[0],arguments[1])','pila.estado.'+id,raw);await p.driver.navigate().refresh();await p.element('#orc');await temporaryBasket(p);const file=await downloadedInvalidCopy(p,raw);
 await replaceTemporary(p);await savedNoticeHidden(p);assert.deepEqual(await storedState(p,id),original);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);assert.equal(await readFile(file,'utf8'),raw);
});

async function secondGuestTab(p){await p.driver.switchTo().newWindow('tab');await p.open();await p.element('[data-vai="casa"]');await p.click('[data-vai="casa"]');await p.element('#catalogo');return p.driver.getWindowHandle();}
scenario('aba antiga preserva escrita externa ate confirmar recarga e reaplicar edicao',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),a=await p.driver.getWindowHandle();await secondGuestTab(p);
 const tomato=original.cesta.find(i=>i.g==='tomate');await centeredClick(p,'#catalogo [data-mais="tomate"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='tomate').qtd===tomato.qtd+1,5000);const external=await savedGuestBasket(p);
 await p.driver.switchTo().window(a);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','alterada em outra aba');const local=await visibleBasket(p);assert.deepEqual(await savedGuestBasket(p),external);
 await p.click('#sair');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.equal(await localSession(p),'visitante');assert.deepEqual(await savedGuestBasket(p),external);
 await p.click('#lerNovamente');const dialog=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await dialog.getText(),/alterações temporárias/);await dialog.dismiss();assert.deepEqual(await visibleBasket(p),local);assert.deepEqual(await savedGuestBasket(p),external);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),external);assert.equal((await visibleBasket(p)).find(i=>i.g==='tomate').qtd,tomato.qtd+1);
 await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===external.cesta.find(i=>i.g==='banana').qtd+1,5000);assert.deepEqual((await savedGuestBasket(p)).cesta,incrementedBasket(external,'banana'));
});
scenario('reutilizacao de aba antiga conserva dados salvos atuais e informa conflito',async p=>{
 const {displayed}=await shoppingForReuse(p),a=await p.driver.getWindowHandle();await secondGuestTab(p);const before=await savedGuestBasket(p),quantity=before.cesta.find(i=>i.g==='banana').qtd;
 await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===quantity+1,5000);const external=await savedGuestBasket(p);
 await p.driver.switchTo().window(a);await p.click('#reutilizarLista');await p.alert(/produtos, quantidades e orçamento serão mantidos/);await p.element('#catalogo');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.deepEqual(await savedGuestBasket(p),external);assert.deepEqual(await visibleBasket(p),displayed);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),external);
});
scenario('conteudo externo invalido nao e sobrescrito e recuperacao atualiza referencia de escrita',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),raw='{externo inválido QA';await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',raw);
 await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.equal(await guestRaw(p),raw);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await p.waitText('#salvamentoAviso','Não foi possível ler');assert.equal(await guestRaw(p),raw);
 await replaceTemporary(p);await savedNoticeHidden(p);const recovered=await savedGuestBasket(p);assert.deepEqual(recovered.cesta,incrementedBasket(before,'banana'));
 await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===recovered.cesta.find(i=>i.g==='banana').qtd+1,5000);await savedNoticeHidden(p);assert.deepEqual((await savedGuestBasket(p)).cesta,incrementedBasket(recovered,'banana'));
});
scenario('estado valido com formatacao legada permite gravacoes sucessivas sem falso conflito',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),formatted=JSON.stringify(original,null,2);await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',formatted);await p.driver.navigate().refresh();await p.element('#catalogo');assert.equal(await guestRaw(p),formatted);
 for(let n=1;n<=2;n++){await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===original.cesta.find(i=>i.g==='banana').qtd+n,5000);await savedNoticeHidden(p);}
 assert.deepEqual((await savedGuestBasket(p)).cesta,original.cesta.map(i=>i.g==='banana'?{...i,qtd:i.qtd+2,qtdPlena:i.qtd+2}:i));
});
scenario('falha de conferencia antes de gravar nao descarta dados e retry detecta mudanca externa',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await p.driver.executeScript('const original=Storage.prototype.getItem;window.__qaBeforeWriteGet=original;Storage.prototype.getItem=function(key){if(key==="pila.estado.visitante")throw new DOMException("QA denied","SecurityError");return original.call(this,key)}');
 await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível conferir');assert.equal(await p.driver.executeScript('return window.__qaBeforeWriteGet.call(localStorage,"pila.estado.visitante")'),raw);
 const external={...before,cesta:incrementedBasket(before,'tomate')};await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0]);Storage.prototype.getItem=window.__qaBeforeWriteGet',JSON.stringify(external));
 await p.click('#salvarNovamente');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.deepEqual(await savedGuestBasket(p),external);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),external);
});

async function downloadedDraft(p,state){
 const file=await downloadedFile(p,'#copiarListaDaAba','Download da lista desta aba solicitado');
 assert.deepEqual(JSON.parse(await readFile(file,'utf8')),state);return file;
}
scenario('copia edicao em conflito antes de recarregar sem substituir escrita da outra aba',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),a=await p.driver.getWindowHandle();await secondGuestTab(p);
 await centeredClick(p,'#catalogo [data-mais="tomate"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='tomate').qtd===before.cesta.find(i=>i.g==='tomate').qtd+1,5000);const external=await savedGuestBasket(p);
 await p.driver.switchTo().window(a);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','alterada em outra aba');const expected={...before,cesta:incrementedBasket(before,'banana')},displayed=await visibleBasket(p),file=await downloadedDraft(p,expected);
 assert.match(file,/pila-lista-desta-aba\.json$/);assert.deepEqual(await savedGuestBasket(p),external);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await localSession(p),'visitante');await p.waitText('#recuperacaoTexto','Não há importação automática');
 await p.click('#sair');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.equal(await localSession(p),'visitante');
 await p.click('#lerNovamente');await p.alert(/alterações temporárias/);await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),external);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),expected);assert.equal(await p.driver.executeScript('return document.getElementById("copiarListaDaAba").hidden'),true);
});
scenario('copia lista com escrita bloqueada mantem pendencia ate retry e preserva metadados',async p=>{
 await guest(p);await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",JSON.stringify({orcamento:1300,pessoas:3,cesta:[],metadataQA:"Família QA"}))');await p.driver.navigate().refresh();await p.element('#orc');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await savedGuestBasket(p))?.cesta?.length,5000);const before=await savedGuestBasket(p),expected={...before,cesta:incrementedBasket(before,'banana')};
 await failStateWrites(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');const file=await downloadedDraft(p,expected);
 assert.deepEqual(await savedGuestBasket(p),before);await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.equal(await localSession(p),'visitante');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),expected);await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),expected);
});
scenario('copia trabalho temporario sem acesso de leitura ao armazenamento',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),raw=await guestRaw(p);await p.click('#sair');await p.element('#formEntrar');
 await p.driver.executeScript('const original=Storage.prototype.getItem;window.__qaDraftGet=original;Storage.prototype.getItem=function(key){if(key==="pila.estado.visitante")throw new DOMException("QA denied","SecurityError");return original.call(this,key)}');
 await p.click('#btVisitante');await p.element('#orc');await temporaryBasket(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await afterDebounce(p);const expected={...original,cesta:incrementedBasket(original,'banana')},file=await downloadedDraft(p,expected);
 assert.deepEqual(JSON.parse(await readFile(file,'utf8')),expected);assert.equal(await p.driver.executeScript('return window.__qaDraftGet.call(localStorage,"pila.estado.visitante")'),raw);assert.equal(await p.driver.executeScript('return document.getElementById("copiarListaInvalida").hidden&&document.getElementById("usarListaTemporaria").hidden'),true);assert.equal(await localSession(p),'visitante');
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível ler');assert.equal(await localSession(p),'visitante');
});
scenario('copia trabalho da conta sem credenciais nem lista do visitante',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const accounts=await localAccounts(p),id=accounts[0].id;
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);const before=await storedState(p,id),expected={...before,cesta:incrementedBasket(before,'banana')};
 await failStateWrites(p,id);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');const file=await downloadedDraft(p,expected),raw=await readFile(file,'utf8');
 assert.deepEqual(JSON.parse(raw),expected);assert.equal(raw.includes('SenhaQA123!'),false);assert.equal(raw.includes('qa@example.test'),false);assert.equal(Object.hasOwn(JSON.parse(raw),'busca'),false);assert.deepEqual(await storedState(p,id),before);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);
});
scenario('falha de download informa erro conserva edicao e permite nova copia real',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),expected={...before,cesta:incrementedBasket(before,'banana')};assert.equal(await p.driver.executeScript('return document.getElementById("copiarListaDaAba").hidden'),true);
 await failStateWrites(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');const displayed=await visibleBasket(p),files=await readdir(p.downloadDir);
 await p.driver.executeScript('window.__qaDraftURL=URL.createObjectURL;URL.createObjectURL=()=>{throw new Error("QA download indisponível")}');await p.click('#copiarListaDaAba');await p.waitText('#recuperacaoTexto','Não foi possível solicitar a lista desta aba');assert.deepEqual(await readdir(p.downloadDir),files);assert.deepEqual(await savedGuestBasket(p),before);assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await localSession(p),'visitante');
 await p.driver.executeScript('URL.createObjectURL=window.__qaDraftURL');const file=await downloadedDraft(p,expected);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),expected);assert.deepEqual(await savedGuestBasket(p),before);assert.deepEqual(await visibleBasket(p),displayed);
});

let copyInputNumber=0;
async function openCopy(p){
 if(!(await p.driver.getCurrentUrl()).endsWith('#/casa/plano'))await p.click('#trilhaWrap [data-rota="#/casa/plano"]');
 await p.element('#orc');if(!await p.driver.executeScript('return document.getElementById("dobraCopia").open'))await centeredClick(p,'#dobraCopia summary');
}
async function chooseCopyFile(p,path){await openCopy(p);await (await p.element('#arquivoCopia')).sendKeys(path);}
async function chooseCopy(p,raw,name='copia'){
 const path=join(p.downloadDir,`${name}-${++copyInputNumber}.json`);await writeFile(path,raw,'utf8');await chooseCopyFile(p,path);return path;
}
const restoredCopy=before=>({...before,cesta:before.cesta.map(i=>({...i,pego:false,faltou:false})),codigo:null,receita:null,corredorAtual:null,ajuste:null,buscaMerc:'',abreBusca:false,abreLista:false,modo:'casa',tipoRec:'todos',aba:'carrinho',montada:before.cesta.length>0});
const acceptCopy=async p=>{await centeredClick(p,'#confirmarCopia');await p.alert(/lista e as edições atuais serão substituídas/);};
scenario('restaura arquivo realmente baixado somente apos previa e confirmacao',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),copy={...original,cesta:incrementedBasket(original,'banana')};await failStateWrites(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');const file=await downloadedDraft(p,copy);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);await centeredClick(p,'#catalogo [data-mais="tomate"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='tomate').qtd===copy.cesta.find(i=>i.g==='tomate').qtd+1,5000);const current=await savedGuestBasket(p);
 await chooseCopyFile(p,file);await p.waitText('#restauracaoTexto','Cópia válida');await p.waitText('#resumoCopia',copy.cesta.length+' produtos');await p.waitText('#itensCopia','Banana');assert.deepEqual(await savedGuestBasket(p),current);
 await acceptCopy(p);await p.element('#catalogo');await savedNoticeHidden(p);const expected=restoredCopy(copy);assert.deepEqual(await savedGuestBasket(p),expected);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),copy);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),expected);assert.equal((await visibleBasket(p)).find(i=>i.g==='banana').qtd,copy.cesta.find(i=>i.g==='banana').qtd);
});
scenario('cancelar confirmacao ou selecao da copia nao muda lista nem sessao',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),copy={...original,cesta:incrementedBasket(original,'banana')};await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');
 await centeredClick(p,'#confirmarCopia');const dialog=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await dialog.getText(),/como nova compra/);await dialog.dismiss();assert.deepEqual(await savedGuestBasket(p),original);assert.equal(await localSession(p),'visitante');
 await centeredClick(p,'#cancelarCopia');assert.equal(await p.driver.executeScript('return document.getElementById("previaCopia").hidden&&document.getElementById("confirmarCopia").disabled'),true);assert.deepEqual(await savedGuestBasket(p),original);
 await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');assert.deepEqual(await savedGuestBasket(p),original);
});
for(const [name,invalid] of [
 ['JSON quebrado',()=>'{inválido QA'],
 ['objeto sem lista',()=>'{}'],
 ['grupo desconhecido',s=>JSON.stringify({...s,cesta:[{g:'nao-existe-qa',qtd:1}]})],
 ['quantidade textual',s=>JSON.stringify({...s,cesta:[{g:'banana',qtd:'2'}]})],
 ['grupo duplicado',s=>JSON.stringify({...s,cesta:[s.cesta[0],s.cesta[0]]})],
 ['chave de prototipo',s=>JSON.stringify(s).replace('{','{"__proto__":{"qa":"recusar"},')]
])scenario('restauracao rejeita '+name+' sem perder lista atual',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p);await chooseCopy(p,invalid(before));await p.waitText('#restauracaoTexto','Nenhuma lista foi alterada');assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');assert.equal(await p.driver.executeScript('return document.getElementById("confirmarCopia").disabled&&document.getElementById("previaCopia").hidden'),true);
});
scenario('restauracao recusa arquivo acima de um MiB antes de oferecer confirmacao',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p);await chooseCopy(p,' '.repeat(1024*1024+1));await p.waitText('#restauracaoTexto','Arquivo maior que 1 MiB');assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await p.driver.executeScript('return document.getElementById("confirmarCopia").disabled'),true);
});
scenario('restauracao com escrita negada conserva copia em memoria e permite retry',async p=>{
 await guest(p);await basket(p);const original=await savedGuestBasket(p),copy={...original,metadataQA:'Cópia QA',cesta:incrementedBasket(original,'banana')};await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');await failStateWrites(p);await acceptCopy(p);await p.element('#catalogo');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.deepEqual(await savedGuestBasket(p),original);assert.equal((await visibleBasket(p)).find(i=>i.g==='banana').qtd,copy.cesta.find(i=>i.g==='banana').qtd);
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.equal(await localSession(p),'visitante');await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),restoredCopy(copy));
});
scenario('restauracao antiga nao sobrescreve escrita externa ocorrida depois da previa',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),copy={...before,cesta:incrementedBasket(before,'banana')},a=await p.driver.getWindowHandle();await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');await secondGuestTab(p);await centeredClick(p,'#catalogo [data-mais="tomate"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='tomate').qtd===before.cesta.find(i=>i.g==='tomate').qtd+1,5000);const external=await savedGuestBasket(p);
 await p.driver.switchTo().window(a);await acceptCopy(p);await p.element('#catalogo');await p.waitText('#salvamentoAviso','alterada em outra aba');assert.deepEqual(await savedGuestBasket(p),external);assert.equal((await visibleBasket(p)).find(i=>i.g==='banana').qtd,copy.cesta.find(i=>i.g==='banana').qtd);assert.equal(await localSession(p),'visitante');
});
scenario('restauracao da conta limpa marcacoes e codigo sem alterar visitante ou cadastro',async p=>{
 const {before:visitor}=await shoppingForReuse(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const accounts=await localAccounts(p),id=accounts[0].id,copy={...visitor,codigo:'<img src=x onerror="window.qaInjecao=true">',metadataQA:'Preservar QA'},accountBefore=await storedState(p,id);
 await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');assert.deepEqual(await storedState(p,id),accountBefore);await acceptCopy(p);await p.element('#catalogo');await savedNoticeHidden(p);assert.deepEqual(await storedState(p,id),restoredCopy(copy));assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);assert.equal(await p.driver.executeScript('return window.qaInjecao===true'),false);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await storedState(p,id),restoredCopy(copy));
});
scenario('restauracao nao contorna bloqueio de leitura da lista salva',async p=>{
 await guest(p);await basket(p);const copy=await savedGuestBasket(p),raw='{dados antigos QA';await corruptGuest(p,raw);await chooseCopy(p,JSON.stringify(copy));await p.waitText('#restauracaoTexto','Cópia válida');await centeredClick(p,'#confirmarCopia');await p.waitText('#restauracaoTexto','Resolva o aviso de leitura ou conflito');assert.equal(await guestRaw(p),raw);assert.equal(await localSession(p),'visitante');assert.equal(await p.driver.executeScript('return document.getElementById("usarListaTemporaria").hidden'),false);
});
scenario('leitura de arquivo falha sem trocar lista e nova selecao recupera previa',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p);await p.driver.executeScript('window.__qaFileText=File.prototype.text;File.prototype.text=function(){return Promise.reject(new Error("QA leitura negada"))}');await chooseCopy(p,JSON.stringify(before));await p.waitText('#restauracaoTexto','Não foi possível ler uma cópia compatível');assert.deepEqual(await savedGuestBasket(p),before);
 await p.driver.executeScript('File.prototype.text=window.__qaFileText');await chooseCopy(p,JSON.stringify(before));await p.waitText('#restauracaoTexto','Cópia válida');assert.deepEqual(await savedGuestBasket(p),before);
});
scenario('arquivo antigo concluido depois de cancelar nao substitui a nova selecao',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),old={...before,pessoas:3},current={...before,pessoas:4};await p.driver.executeScript('const original=File.prototype.text;File.prototype.text=function(){const text=original.call(this);return this.name.startsWith("slow-")?new Promise(resolve=>{window.__qaReleaseCopy=()=>resolve(text)}):text}');
 await chooseCopy(p,JSON.stringify(old),'slow');await p.waitText('#restauracaoTexto','Lendo a cópia local');await centeredClick(p,'#cancelarCopia');await chooseCopy(p,JSON.stringify(current));await p.waitText('#restauracaoTexto','Cópia válida');await p.driver.executeScript('window.__qaReleaseCopy()');await p.waitText('#resumoCopia','4 pessoas');assert.deepEqual(await savedGuestBasket(p),before);await acceptCopy(p);await p.element('#catalogo');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),restoredCopy(current));
});

async function downloadedCurrent(p,state){
 await openCopy(p);const file=await downloadedFile(p,'#copiarListaAtual','Download da lista desta aba solicitado','#copiaAtualTexto');
 assert.deepEqual(JSON.parse(await readFile(file,'utf8')),state);return file;
}
scenario('baixa lista saudavel e restaura copia real sem provocar falha de armazenamento',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),file=await downloadedCurrent(p,before),raw=await guestRaw(p);assert.match(file,/pila-lista-desta-aba\.json$/);assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),true);assert.equal(await localSession(p),'visitante');
 await p.click('#trilhaWrap [data-rota="#/casa/cesta"]');await p.element('#catalogo');await centeredClick(p,'#catalogo [data-mais="banana"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===before.cesta.find(i=>i.g==='banana').qtd+1,5000);assert.notEqual(await guestRaw(p),raw);await chooseCopyFile(p,file);await p.waitText('#restauracaoTexto','Cópia válida');await acceptCopy(p);await p.element('#catalogo');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),restoredCopy(before));assert.deepEqual(JSON.parse(await readFile(file,'utf8')),before);
 await p.driver.navigate().refresh();await p.element('#catalogo');assert.deepEqual(await savedGuestBasket(p),restoredCopy(before));
});
scenario('copia inicial vazia nao cria estado salvo e pode ser restaurada explicitamente',async p=>{
 await guest(p);const raw=await guestRaw(p),session=await localSession(p);await openCopy(p);const file=await downloadedFile(p,'#copiarListaAtual','Download da lista desta aba solicitado','#copiaAtualTexto'),copy=JSON.parse(await readFile(file,'utf8'));
 assert.equal(copy.pessoas,2);assert.equal(copy.dias,15);assert.equal(copy.orcamento,null);assert.deepEqual(copy.cesta,[]);assert.equal(Object.hasOwn(copy,'busca'),false);assert.equal(await guestRaw(p),raw);assert.equal(await localSession(p),session);assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),true);
 await chooseCopyFile(p,file);await p.waitText('#restauracaoTexto','Cópia válida');await p.waitText('#resumoCopia','0 produtos');await acceptCopy(p);await p.element('#orc');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),restoredCopy(copy));assert.match(await p.driver.getCurrentUrl(),/#\/casa\/plano$/);
});
scenario('baixar lista atual conserva previa de outro arquivo e exporta somente trabalho atual',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),candidate={...before,pessoas:4,cesta:incrementedBasket(before,'banana')};await chooseCopy(p,JSON.stringify(candidate));await p.waitText('#restauracaoTexto','Cópia válida');const summary=await p.text('#resumoCopia'),items=await p.text('#itensCopia'),file=await downloadedCurrent(p,before);
 assert.equal(await p.text('#resumoCopia'),summary);assert.equal(await p.text('#itensCopia'),items);assert.equal(await (await p.element('#confirmarCopia')).isEnabled(),true);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');await acceptCopy(p);await p.element('#catalogo');await savedNoticeHidden(p);assert.deepEqual(await savedGuestBasket(p),restoredCopy(candidate));assert.deepEqual(JSON.parse(await readFile(file,'utf8')),before);
});
scenario('baixa lista saudavel da conta sem cadastro sessao ou alteracao do visitante',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const accounts=await localAccounts(p),id=accounts[0].id;await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);const before=await storedState(p,id),file=await downloadedCurrent(p,before),text=await readFile(file,'utf8');
 assert.deepEqual(JSON.parse(text),before);for(const secret of ['SenhaQA123!','qa@example.test',id])assert.equal(text.includes(secret),false);assert.equal(Object.hasOwn(JSON.parse(text),'busca'),false);assert.deepEqual(await storedState(p,id),before);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);
});
scenario('falha ao baixar lista saudavel permite retry e nao cria pendencia de salvamento',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p);await openCopy(p);const files=await readdir(p.downloadDir);await p.driver.executeScript('window.__qaCurrentURL=URL.createObjectURL;URL.createObjectURL=()=>{throw new Error("QA download indisponível")}');await centeredClick(p,'#copiarListaAtual');await p.waitText('#copiaAtualTexto','Não foi possível solicitar a lista desta aba');assert.deepEqual(await readdir(p.downloadDir),files);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),true);
 await p.driver.executeScript('URL.createObjectURL=window.__qaCurrentURL');const file=await downloadedCurrent(p,before);assert.deepEqual(JSON.parse(await readFile(file,'utf8')),before);assert.deepEqual(await savedGuestBasket(p),before);await p.click('#sair');await p.element('#formEntrar');assert.equal(await localSession(p),null);assert.deepEqual(await savedGuestBasket(p),before);
});

async function literalPaymentCode(p,expected){
 await p.element('#bilhete .cod');await afterDebounce(p);
 const rendered=await p.driver.executeScript('const code=document.querySelector("#bilhete .cod");return {text:code.textContent,elements:code.childElementCount,executed:window.qaCodigoExecutado===true}');
 assert.deepEqual(rendered,{text:expected,elements:0,executed:false});
}
scenario('codigo salvo com marcacao aparece como texto sem criar elementos ou executar evento',async p=>{
 const {before}=await shoppingForReuse(p),code='<svg onload="window.qaCodigoExecutado=true"></svg><b>QA & "texto"</b>',expected={...before,codigo:code};
 const raw=JSON.stringify(expected);await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',raw);await p.driver.navigate().refresh();await literalPaymentCode(p,code);assert.equal(await guestRaw(p),raw);assert.equal(await localSession(p),'visitante');assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),true);
 await p.click('#v-pagar [data-guarda="canal"] [data-v="caixa"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).canal==='caixa',5000);await literalPaymentCode(p,code);assert.deepEqual(await savedGuestBasket(p),{...expected,canal:'caixa'});
});
scenario('codigo legado da conta preserva caracteres literais sem alterar visitante ou cadastro',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);const accounts=await localAccounts(p),id=accounts[0].id;
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);await p.click('#troca [data-modo="mercado"]');await centeredClick(p,'.corredor-atual [data-pega="banana"]');await p.click('#bSeguir');await p.element('#bilhete .cod');await p.driver.wait(async()=>!!(await storedState(p,id))?.codigo,5000);
 const before=await storedState(p,id),code='LEGADO-QA & <"código">',expected={...before,codigo:code},raw=JSON.stringify(expected);await p.driver.executeScript('localStorage.setItem(arguments[0],arguments[1])','pila.estado.'+id,raw);await p.driver.navigate().refresh();await literalPaymentCode(p,code);
 assert.equal(await p.driver.executeScript('return localStorage.getItem(arguments[0])','pila.estado.'+id),raw);assert.deepEqual(await storedState(p,id),expected);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);
});
scenario('codigo gerado normalmente continua literal com mesmo QR apos recarga',async p=>{
 const {before}=await shoppingForReuse(p);assert.match(before.codigo,/^PLA-[A-Z2-9]{4}-\d{4}$/);await literalPaymentCode(p,before.codigo);await p.element('#bilhete .qr svg');const qr=await p.driver.executeScript('return document.querySelector("#bilhete .qr").innerHTML');
 await p.driver.navigate().refresh();await literalPaymentCode(p,before.codigo);await p.element('#bilhete .qr svg');assert.equal(await p.driver.executeScript('return document.querySelector("#bilhete .qr").innerHTML'),qr);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');
});

async function downloadedShoppingText(p){
 await openCopy(p);const before=new Set(await readdir(p.downloadDir));let file;
 await centeredClick(p,'#baixarListaCompras');await p.waitText('#listaComprasTexto','Download da lista de compras solicitado');
 await p.driver.wait(async()=>{
  for(const name of await readdir(p.downloadDir)){
   if(before.has(name)||!name.endsWith('.txt'))continue;
   const path=join(p.downloadDir,name);try{await readFile(path,'utf8');file=path;return true;}catch{}
  }return false;
 },10000,'lista TXT concluida pelo Chrome');return file;
}
scenario('baixa lista de compras por corredor com quantidades marcas e estimativas sem alterar estado',async p=>{
 await guest(p);await basket(p);const initial=await savedGuestBasket(p);
 const item=(g,qtd,eco=false)=>({...initial.cesta.find(i=>i.g===g),g,qtd,qtdPlena:qtd,eco});
 const fixture={...initial,filtro:'vendido',cesta:[item('arroz',1,true),item('leite',2),item('banana',1.5)]};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#catalogo');
 const raw=await guestRaw(p),session=await localSession(p),file=await downloadedShoppingText(p);
 assert.match(file,/pila-lista-de-compras\.txt$/);
 assert.equal(await readFile(file,'utf8'),[
  'PILA — Lista de compras','Produtos: 3','Orçamento: R$ 1300,00','',
  'Corredor 1 — Hortifruti','- Banana | 1,5 kg | Banana caturra | R$ 10,35','',
  'Corredor 4 — Frios e laticínios','- Leite | 2 L | Piá integral | R$ 11,20','',
  'Corredor 5 — Mercearia salgada','- Arroz branco | 1 5kg | Essencial Super | R$ 19,90','',
  'Total estimado: R$ 41,45','Valores do catálogo fictício. Não confirma preço ou pagamento.',''
 ].join('\n'));
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),fixture);assert.equal(await localSession(p),session);
 assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),true);
});
scenario('lista de compras vazia informa motivo sem criar arquivo ou estado salvo',async p=>{
 await guest(p);await openCopy(p);const before=await readdir(p.downloadDir),raw=await guestRaw(p),session=await localSession(p);
 await centeredClick(p,'#baixarListaCompras');await p.waitText('#listaComprasTexto','A lista está vazia');
 assert.deepEqual(await readdir(p.downloadDir),before);assert.equal(await guestRaw(p),raw);assert.equal(await localSession(p),session);
});
scenario('falha de TXT permite nova tentativa e copia edicao pendente sem liberar saida',async p=>{
 await guest(p);await basket(p);const before=await savedGuestBasket(p),quantity=before.cesta.find(i=>i.g==='banana').qtd+1;
 await failStateWrites(p);await centeredClick(p,'#catalogo [data-mais="banana"]');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 await openCopy(p);const files=await readdir(p.downloadDir);
 await p.driver.executeScript('window.__qaShoppingURL=URL.createObjectURL;URL.createObjectURL=()=>{throw Error("QA download")};');
 await centeredClick(p,'#baixarListaCompras');await p.waitText('#listaComprasTexto','Não foi possível baixar');
 assert.deepEqual(await readdir(p.downloadDir),files);assert.deepEqual(await savedGuestBasket(p),before);
 await p.driver.executeScript('URL.createObjectURL=window.__qaShoppingURL');
 const file=await downloadedShoppingText(p),text=await readFile(file,'utf8');
 assert.ok(text.includes(`- Banana | ${String(quantity).replace('.',',')} kg |`));
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');
 assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),false);
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.equal(await localSession(p),'visitante');
});
scenario('TXT da conta nao inclui cadastro ou sessao e preserva previa de restauracao',async p=>{
 await guest(p);await basket(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#formEntrar');await register(p);
 const accounts=await localAccounts(p),id=accounts[0].id;await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');await p.click('#btMontar');await p.element('#catalogo');
 await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);const original=await storedState(p,id);
 await chooseCopy(p,JSON.stringify({...original,cesta:incrementedBasket(original,'banana')}));await p.waitText('#restauracaoTexto','Cópia válida');
 const summary=await p.text('#resumoCopia'),items=await p.text('#itensCopia'),file=await downloadedShoppingText(p),text=await readFile(file,'utf8');
 for(const value of ['qa@example.test','SenhaQA123!','Pessoa QA'])assert.equal(text.includes(value),false);
 assert.equal(await p.text('#resumoCopia'),summary);assert.equal(await p.text('#itensCopia'),items);
 assert.deepEqual(await storedState(p,id),original);assert.deepEqual(await savedGuestBasket(p),visitor);
 assert.deepEqual(await localAccounts(p),accounts);assert.equal(await localSession(p),id);
});

const catalogIds=p=>p.driver.executeScript('return [...document.querySelectorAll("#catalogo [data-mais]")].map(e=>e.dataset.mais)');
const marketIds=p=>p.driver.executeScript('return [...document.querySelectorAll("#resBuscaMerc [data-addmerc]")].map(e=>e.dataset.addmerc)');
scenario('busca do catalogo aceita nomes e marcas sem acentos mantendo a lista',async p=>{
 await guest(p);await basket(p);await p.click('#abas [data-aba="todos"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.aba==='todos',5000);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),total=await p.text('#bTotal');
 for(const [query,id,name] of [['  CAFE  ','cafe','Café torrado'],['feijao','feijao','Feijão preto'],['ACUCAR','acucar','Açúcar'],['uniao','acucar','Açúcar'],['cafe\u0301','cafe','Café torrado']]){
  await p.fill('#busca',query);assert.deepEqual(await catalogIds(p),[id]);await p.waitText('#catalogo .nome',name);
 }
 await p.fill('#busca','<img id="qa-search-text">');await p.waitText('#catalogo','Nada encontrado');assert.deepEqual(await catalogIds(p),[]);
 assert.equal(await p.driver.executeScript('return document.getElementById("qa-search-text")'),null);
 // WebDriver clear() does not dispatch input; delete one typed character as a user would.
 await p.fill('#busca','x');await (await p.element('#busca')).sendKeys(Key.BACK_SPACE);
 assert.equal(await (await p.element('#busca')).getAttribute('value'),'');assert.ok((await catalogIds(p)).length>3);
 assert.equal(await guestRaw(p),raw);assert.deepEqual((await savedGuestBasket(p)).cesta,before.cesta);assert.equal(await p.text('#bTotal'),total);
});
scenario('busca normalizada respeita restricoes cesta e corredor selecionados',async p=>{
 await guest(p);await basket(p);const initial=await savedGuestBasket(p),fixture={...initial,restricoes:['gluten'],aba:'todos',cesta:initial.cesta.filter(i=>i.g==='feijao')};
 assert.equal(fixture.cesta.length,1);
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));await p.driver.navigate().refresh();await p.element('#catalogo');
 await p.fill('#busca','PAO');assert.deepEqual(await catalogIds(p),['pao_sg']);await p.waitText('#catalogo','Pão sem glúten');
 await centeredClick(p,'#abas [data-aba="carrinho"]');assert.deepEqual(await catalogIds(p),[]);
 await p.fill('#busca','FEIJAO');assert.deepEqual(await catalogIds(p),['feijao']);
 await centeredClick(p,'#abas [data-aba="6"]');assert.deepEqual(await catalogIds(p),[]);
 await p.fill('#busca','cafe');assert.deepEqual(await catalogIds(p),['cafe']);
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.aba==='6',5000);
 const persisted=await savedGuestBasket(p);assert.deepEqual(persisted.cesta,fixture.cesta);assert.deepEqual(persisted.restricoes,['gluten']);
});
scenario('busca do mercado ignora acentos preserva consulta e adiciona sem duplicar',async p=>{
 await guest(p);await basket(p);const initial=await savedGuestBasket(p),fixture={...initial,cesta:initial.cesta.filter(i=>i.g==='banana'),abreBusca:false,buscaMerc:''};
 assert.equal(fixture.cesta.length,1);await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));await p.driver.navigate().refresh();await p.element('#catalogo');
 await p.click('#troca [data-modo="mercado"]');await p.element('#rotaCorpo');await centeredClick(p,'#dobraBusca summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.abreBusca===true,5000);const raw=await guestRaw(p),before=await savedGuestBasket(p);
 for(const [query,id] of [['  CAFE  ','cafe'],['FEIJAO','feijao'],['acucar','acucar'],['cafe\u0301','cafe']]){
  await p.fill('#buscaMerc',query);assert.deepEqual(await marketIds(p),[id]);
 }
 await p.fill('#buscaMerc','é');assert.deepEqual(await marketIds(p),[]);
 await p.fill('#buscaMerc','<img id="qa-market-text">');await p.waitText('#resBuscaMerc','Nada com');assert.equal(await p.driver.executeScript('return document.getElementById("qa-market-text")'),null);
 assert.equal(await guestRaw(p),raw);
 await p.fill('#buscaMerc','cafe');await centeredClick(p,'#resBuscaMerc [data-addmerc="cafe"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.cesta?.length===2,5000);
 const after=await savedGuestBasket(p);assert.deepEqual(after.cesta[0],before.cesta[0]);assert.equal(after.cesta.filter(i=>i.g==='cafe').length,1);assert.equal(after.cesta[1].qtd,1);
 assert.deepEqual(await marketIds(p),[]);await p.waitText('#resBuscaMerc','Nada com');await p.waitText('.corredor-atual','Café torrado');
});

async function pendingRouteFixture(p){
 await guest(p);await basket(p);const initial=await savedGuestBasket(p);
 const item=(g,flags={})=>({g,qtd:1,qtdPlena:1,protegido:false,trocado:null,eco:false,...flags});
 const fixture={...initial,modo:'mercado',corredorAtual:1,abreBusca:false,abreLista:false,buscaMerc:'',codigo:null,
  cesta:[item('banana'),item('tomate',{pego:true}),item('batata',{faltou:true}),item('cafe')]};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.open('/index.html#/mercado/rota');await p.element('#rotaSoPendentes');await afterDebounce(p);
 assert.deepEqual((await savedGuestBasket(p)).cesta,fixture.cesta);return fixture;
}
async function visibleRouteIds(p,scope='#itensCorredor'){
 const elements=await p.driver.findElements({css:scope+' [data-pega]'}),ids=[];
 for(const e of elements)if(await e.isDisplayed())ids.push(await e.getAttribute('data-pega'));
 return ids.sort();
}
scenario('filtro de pendentes funciona pelo teclado sem gravar ou alterar resumo e lista',async p=>{
 await pendingRouteFixture(p);const before=await savedGuestBasket(p),raw=await guestRaw(p),summary=await p.text('#mercPegos'),value=await p.text('#mercValor');
 assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 await p.driver.executeScript(`window.__qaRouteWrites=0;window.__qaRouteSetItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key){if(this===localStorage&&key==='pila.estado.visitante')window.__qaRouteWrites++;return window.__qaRouteSetItem.apply(this,arguments)};`);
 const checkbox=await p.element('#rotaSoPendentes');await checkbox.sendKeys(Key.SPACE);
 assert.equal(await checkbox.isSelected(),true);assert.deepEqual(await visibleRouteIds(p),['banana']);
 await p.waitText('#rotaFiltroTexto','1 item pendente');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaSoPendentes');
 await checkbox.sendKeys(Key.SPACE);assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 await p.waitText('#rotaFiltroTexto','Mostrando todos');await afterDebounce(p);
 assert.equal(await p.driver.executeScript('return window.__qaRouteWrites'),0);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await p.text('#mercPegos'),summary);assert.equal(await p.text('#mercValor'),value);
});
scenario('marcar ultimo pendente mostra vazio e lista inteira permite desfazer com filtro ativo',async p=>{
 const fixture=await pendingRouteFixture(p);await centeredClick(p,'#rotaSoPendentes');
 await centeredClick(p,'#itensCorredor [data-pega="banana"]');await p.waitText('#rotaFiltroTexto','Nenhum item pendente');
 assert.deepEqual(await visibleRouteIds(p),[]);assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').pego===true,5000);
 assert.deepEqual((await savedGuestBasket(p)).cesta,fixture.cesta.map(i=>i.g==='banana'?{...i,pego:true,faltou:false}:i));
 await centeredClick(p,'#dobraLista summary');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 await centeredClick(p,'#listaToda [data-pega="tomate"]');await p.waitText('#rotaFiltroTexto','1 item pendente');
 assert.deepEqual(await visibleRouteIds(p),['tomate']);assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 await centeredClick(p,'#itensCorredor [data-faltou="tomate"]');await p.waitText('#rotaFiltroTexto','Nenhum item pendente');
 await centeredClick(p,'#listaToda [data-faltou="batata"]');await p.waitText('#rotaFiltroTexto','1 item pendente');
 assert.deepEqual(await visibleRouteIds(p),['batata']);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='batata').faltou===false,5000);
 const saved=await savedGuestBasket(p);assert.equal(saved.cesta.length,4);assert.equal(saved.cesta.find(i=>i.g==='tomate').faltou,true);
 assert.deepEqual(saved.cesta.find(i=>i.g==='cafe'),fixture.cesta.find(i=>i.g==='cafe'));
});
scenario('filtro acompanha navegacao de corredores e recarga volta a mostrar todos',async p=>{
 const fixture=await pendingRouteFixture(p);await centeredClick(p,'#rotaSoPendentes');
 await centeredClick(p,'#tiraCorr [data-corr="6"]');assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.deepEqual(await visibleRouteIds(p),['cafe']);await p.waitText('#rotaFiltroTexto','1 item pendente');
 await centeredClick(p,'#corrAnt');assert.deepEqual(await visibleRouteIds(p),['banana']);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).corredorAtual===1,5000);const before=await savedGuestBasket(p);
 assert.deepEqual(before.cesta,fixture.cesta);assert.equal(Object.hasOwn(before,'somentePendentesRota'),false);
 await p.driver.navigate().refresh();await p.element('#rotaSoPendentes');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),false);assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');
});

const corridorSummary=async p=>(await p.text('#resumoCorredor')).replace(/\s+/g,' ').trim();
scenario('resumo do corredor distingue faltantes de pegos inclusive sem pendencias',async p=>{
 const fixture=await pendingRouteFixture(p);
 assert.equal(await corridorSummary(p),'1 pego 1 a pegar 1 não encontrado');
 assert.equal(await (await p.element('#resumoCorredor')).getAttribute('role'),'status');
 await centeredClick(p,'#itensCorredor [data-faltou="banana"]');
 assert.equal(await corridorSummary(p),'1 pego 0 a pegar 2 não encontrados');
 await centeredClick(p,'#itensCorredor [data-faltou="tomate"]');
 assert.equal(await corridorSummary(p),'0 pegos 0 a pegar 3 não encontrados');
 const expected={...fixture,cesta:fixture.cesta.map(i=>['banana','tomate'].includes(i.g)?{...i,pego:false,faltou:true}:i)};
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.filter(i=>i.faltou&&!i.pego).length===3,5000);
 assert.deepEqual((await savedGuestBasket(p)).cesta,expected.cesta);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await centeredClick(p,'#rotaSoPendentes');assert.deepEqual(await visibleRouteIds(p),[]);
 assert.equal(await corridorSummary(p),'0 pegos 0 a pegar 3 não encontrados');
 assert.equal(await guestRaw(p),raw);assert.equal((await p.text('#mercValor')).replace(/\s+/g,' '),'R$ 0,00 no carrinho · 3 não achados');
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');
 assert.equal(await corridorSummary(p),'0 pegos 0 a pegar 3 não encontrados');
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await localSession(p),'visitante');
});
scenario('resumo acompanha marcar desfazer e navegar sem misturar corredores',async p=>{
 const fixture=await pendingRouteFixture(p);
 for(const id of ['banana','batata'])await centeredClick(p,'#itensCorredor [data-pega="'+id+'"]');
 assert.equal(await corridorSummary(p),'3 pegos 0 a pegar 0 não encontrados');
 await centeredClick(p,'#tiraCorr [data-corr="6"]');
 assert.equal(await corridorSummary(p),'0 pegos 1 a pegar 0 não encontrados');
 await centeredClick(p,'#corrAnt');assert.equal(await corridorSummary(p),'3 pegos 0 a pegar 0 não encontrados');
 await centeredClick(p,'#itensCorredor [data-pega="tomate"]');
 assert.equal(await corridorSummary(p),'2 pegos 1 a pegar 0 não encontrados');
 const expected=fixture.cesta.map(i=>i.g==='cafe'?i:i.g==='tomate'?{...i,pego:false}:{...i,pego:true,faltou:false});
 await p.driver.wait(async()=>{const items=(await savedGuestBasket(p)).cesta;return items.filter(i=>i.pego).length===2&&!items.find(i=>i.g==='tomate').pego;},5000);
 const saved=await savedGuestBasket(p);assert.deepEqual(saved.cesta,expected);assert.equal(saved.corredorAtual,1);
 assert.equal(saved.orcamento,fixture.orcamento);assert.equal(saved.codigo,fixture.codigo);
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');
 assert.equal(await corridorSummary(p),'2 pegos 1 a pegar 0 não encontrados');assert.deepEqual(await savedGuestBasket(p),saved);
});

async function overlappingFlagsFixture(p, mixed=false){
 const initial=await pendingRouteFixture(p);
 const fixture={...initial,codigo:'PLA-QA-2026',cesta:initial.cesta.map(i=>({...i,pego:mixed?['tomate','batata'].includes(i.g):true,faltou:mixed?i.g!=='cafe':true}))};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);return fixture;
}
const marketProgress=p=>p.driver.executeScript('return document.getElementById("mercBarra").style.width');
scenario('marcacoes legadas sobrepostas nao duplicam progresso nem itens nao encontrados',async p=>{
 const fixture=await overlappingFlagsFixture(p),raw=await guestRaw(p);
 assert.equal(await corridorSummary(p),'3 pegos 0 a pegar 0 não encontrados');
 assert.equal(await p.text('#mercPegos'),'4 de 4 itens');assert.equal(await marketProgress(p),'100%');
 assert.equal((await p.text('#mercValor')).includes('não achad'),false);
 await centeredClick(p,'#bSeguir');await p.element('#bilhete .cod');
 const summary=await p.text('#resumoPedido');
 assert.ok(summary.includes('Produtos levados'));assert.ok(summary.includes('4 de 4'));
 assert.equal(summary.includes('Não encontrados na loja'),false);
 assert.equal(await p.text('#bilhete .val'),await p.text('#bTotal'));
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),fixture);
 await p.driver.navigate().refresh();await p.element('#bilhete .cod');
 assert.equal((await p.text('#resumoPedido')).includes('Não encontrados na loja'),false);assert.deepEqual(await savedGuestBasket(p),fixture);
});
scenario('resumos de lista mista incluem somente faltantes efetivos preservando dados legados',async p=>{
 const fixture=await overlappingFlagsFixture(p,true),raw=await guestRaw(p);
 assert.equal(await corridorSummary(p),'2 pegos 0 a pegar 1 não encontrado');
 assert.equal(await p.text('#mercPegos'),'2 de 4 itens');assert.equal(await marketProgress(p),'75%');
 assert.ok((await p.text('#mercValor')).endsWith(' · 1 não achado'));
 await centeredClick(p,'#bSeguir');await p.element('#bilhete .cod');
 const missing=await p.driver.executeScript('return [...document.querySelectorAll("#resumoPedido li")].find(e=>e.querySelector("span")?.textContent==="Não encontrados na loja")?.querySelector("b")?.textContent');
 assert.equal(missing,'Banana');assert.equal(await p.text('#bilhete .val'),await p.text('#bTotal'));
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),fixture);
});
scenario('acoes explicitas resolvem flags sobrepostas conforme estado exibido e persistem',async p=>{
 const fixture=await overlappingFlagsFixture(p);
 await centeredClick(p,'#itensCorredor [data-pega="banana"]');
 assert.equal(await corridorSummary(p),'2 pegos 1 a pegar 0 não encontrados');
 await centeredClick(p,'#itensCorredor [data-faltou="tomate"]');
 assert.equal(await corridorSummary(p),'1 pego 1 a pegar 1 não encontrado');
 assert.equal(await (await p.element('#itensCorredor [data-pega="banana"]')).getAttribute('data-estado'),'aberto');
 assert.equal(await (await p.element('#itensCorredor [data-pega="tomate"]')).getAttribute('data-estado'),'faltou');
 const expected={...fixture,cesta:fixture.cesta.map(i=>i.g==='banana'?{...i,pego:false,faltou:false}:i.g==='tomate'?{...i,pego:false,faltou:true}:i)};
 await p.driver.wait(async()=>{const items=(await savedGuestBasket(p)).cesta,b=items.find(i=>i.g==='banana'),t=items.find(i=>i.g==='tomate');return b.pego===false&&b.faltou===false&&t.pego===false&&t.faltou===true;},5000);
 assert.deepEqual(await savedGuestBasket(p),expected);assert.equal(await marketProgress(p),'75%');
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');
 assert.equal(await corridorSummary(p),'1 pego 1 a pegar 1 não encontrado');assert.deepEqual(await savedGuestBasket(p),expected);
});

async function shortcutFixture(p){
 const initial=await pendingRouteFixture(p);
 const item=(g,flags)=>({g,qtd:1,qtdPlena:1,protegido:false,trocado:null,eco:false,...flags});
 const fixture={...initial,cesta:[...initial.cesta,item('frango',{pego:true}),item('leite',{faltou:true}),item('arroz',{pego:true,faltou:true})]};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#corrPendente');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);return fixture;
}
scenario('atalho de pendencias pula corredores resolvidos e retorna ao inicio preservando lista e foco',async p=>{
 const fixture=await shortcutFixture(p);await centeredClick(p,'#rotaSoPendentes');
 const value=await p.text('#mercValor'),progress=await marketProgress(p);
 await p.waitText('#rotaPendenciaTexto','corredor 6');
 const button=await p.element('#corrPendente');assert.equal(await button.isEnabled(),true);
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",inline:"nearest"})',button);await button.sendKeys(Key.ENTER);
 await p.waitText('#rotaTituloCorredor','Mercearia doce');assert.deepEqual(await visibleRouteIds(p),['cafe']);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaTituloCorredor');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).corredorAtual===6,5000);
 assert.deepEqual(await savedGuestBasket(p),{...fixture,corredorAtual:6});
 assert.equal(await p.text('#mercValor'),value);assert.equal(await marketProgress(p),progress);
 await p.waitText('#rotaPendenciaTexto','corredor 1');await centeredClick(p,'#corrPendente');
 await p.waitText('#rotaTituloCorredor','Hortifruti');assert.deepEqual(await visibleRouteIds(p),['banana']);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaTituloCorredor');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).corredorAtual===1,5000);assert.deepEqual(await savedGuestBasket(p),fixture);
 assert.equal(await p.text('#mercValor'),value);assert.equal(await marketProgress(p),progress);
});
scenario('atalho informa pendencia local ou nenhuma e reativa ao desfazer item da lista inteira',async p=>{
 const fixture=await shortcutFixture(p);await centeredClick(p,'#corrPendente');
 await p.waitText('#rotaTituloCorredor','Mercearia doce');await centeredClick(p,'#itensCorredor [data-pega="cafe"]');
 await centeredClick(p,'#corrPendente');await p.waitText('#rotaTituloCorredor','Hortifruti');
 assert.equal(await (await p.element('#corrPendente')).isEnabled(),false);await p.waitText('#rotaPendenciaTexto','Os itens a pegar estão neste corredor.');
 await centeredClick(p,'#itensCorredor [data-faltou="banana"]');
 assert.equal(await (await p.element('#corrPendente')).isEnabled(),false);await p.waitText('#rotaPendenciaTexto','Nenhum item a pegar. Confira também os não encontrados');
 assert.match(await p.driver.getCurrentUrl(),/#\/mercado\/rota$/,'nao encaminha ao caixa automaticamente');
 await centeredClick(p,'#dobraLista summary');await centeredClick(p,'#listaToda [data-faltou="leite"]');
 assert.equal(await (await p.element('#corrPendente')).isEnabled(),true);await p.waitText('#rotaPendenciaTexto','corredor 4');
 await centeredClick(p,'#corrPendente');await p.waitText('#rotaTituloCorredor','Frios e laticínios');
 assert.deepEqual(await visibleRouteIds(p),['leite']);assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaTituloCorredor');
 const expected={...fixture,corredorAtual:4,abreLista:true,cesta:fixture.cesta.map(i=>i.g==='cafe'?{...i,pego:true,faltou:false}:i.g==='banana'?{...i,pego:false,faltou:true}:i.g==='leite'?{...i,faltou:false}:i)};
 await p.driver.wait(async()=>(await savedGuestBasket(p)).corredorAtual===4,5000);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#corrPendente')).isEnabled(),false);await p.waitText('#rotaPendenciaTexto','Os itens a pegar estão neste corredor.');
});

async function quantityFixture(p){
 await guest(p);await basket(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,aba:'carrinho',filtro:'vendido',metadataQA:'Lista editável QA',cesta:[
  {g:'banana',qtd:1,qtdPlena:2,protegido:true,trocado:null,eco:true,pego:true,faltou:false,daReceita:true,metadataQA:'Preservar item QA'},
  {g:'cafe',qtd:2,qtdPlena:2,protegido:false,trocado:null,eco:false}
 ]};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);return fixture;
}
const quantityEdited=(before,g,qtd)=>({...before,cesta:before.cesta.map(i=>i.g===g?{...i,qtd,qtdPlena:qtd}:i)});
async function editQuantity(p,g,value){
 await centeredClick(p,'#catalogo [data-qtd="'+g+'"]');await p.alert(/Quantidade de/,value);
}
scenario('editar quantidade direta aceita virgula e ponto preservando atributos totais e recarga',async p=>{
 const fixture=await quantityFixture(p);
 await p.waitText('#bTotal','R$ 55,29');
 const button=await p.element('#catalogo [data-qtd="banana"]');
 assert.match(await button.getAttribute('aria-label'),/Editar quantidade de Banana.*kg/);
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',button);
 await button.sendKeys(Key.ENTER);await p.alert(/Quantidade de Banana/,'2,25');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===2.25,5000);
 const first=quantityEdited(fixture,'banana',2.25);assert.deepEqual(await savedGuestBasket(p),first);
 await p.waitText('#bTotal','R$ 62,15');assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtd'),'banana');
 assert.equal(await p.text('#catalogo [data-qtd="banana"]'),'2.25');
 assert.match(await p.text('#catalogo'),/Feira do Dia/);
 await editQuantity(p,'banana','3.2');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===3.2,5000);
 const second=quantityEdited(first,'banana',3.2);assert.deepEqual(await savedGuestBasket(p),second);
 await p.waitText('#bTotal','R$ 67,37');assert.equal(await localSession(p),'visitante');
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');
 assert.equal(await p.text('#catalogo [data-qtd="banana"]'),'3.2');await p.waitText('#bTotal','R$ 67,37');
 assert.deepEqual(await savedGuestBasket(p),second);
});
scenario('cancelar manter ou informar quantidade invalida nao modifica lista nem grava',async p=>{
 const fixture=await quantityFixture(p),raw=await guestRaw(p),displayed=await visibleBasket(p);
 await p.driver.executeScript('window.__qaQuantityWrites=[];window.__qaQuantitySet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==="pila.estado.visitante")window.__qaQuantityWrites.push(value);return window.__qaQuantitySet.call(this,key,value);};');
 await centeredClick(p,'#catalogo [data-qtd="banana"]');const cancel=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await cancel.getText(),/Quantidade de Banana/);await cancel.dismiss();
 await editQuantity(p,'banana',undefined);
 for(const invalid of ['','   ','0','-1','2abc','1,2,3','Infinity','1e309','0x10']){
  await editQuantity(p,'banana',invalid);await p.alert(/quantidade válida maior que zero/);
  assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await guestRaw(p),raw);
 }
 await afterDebounce(p);assert.deepEqual(await p.driver.executeScript('return window.__qaQuantityWrites'),[]);
 assert.deepEqual(await savedGuestBasket(p),fixture);assert.equal(fixture.cesta[0].qtdPlena,2,'valor igual não normaliza o valor pleno antigo');
});
scenario('quantidade editada da conta permanece em memoria quando gravacao falha e retry preserva visitante',async p=>{
 await quantityFixture(p);const visitor=await savedGuestBasket(p);await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');
 await register(p);const accounts=await localAccounts(p),id=accounts[0].id;await basket(p);
 await p.driver.wait(async()=>!!(await storedState(p,id))?.cesta?.length,5000);
 const before=await storedState(p,id),target=before.cesta.find(i=>i.g==='banana');assert.ok(target);
 await failStateWrites(p,id);await editQuantity(p,'banana','2.25');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.deepEqual(await storedState(p,id),before);assert.deepEqual(await savedGuestBasket(p),visitor);
 assert.equal((await visibleBasket(p)).find(i=>i.g==='banana').qtd,2.25);assert.deepEqual(await localAccounts(p),accounts);
 await p.click('#sair');await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.equal(await localSession(p),id);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected=quantityEdited(before,'banana',2.25);assert.deepEqual(await storedState(p,id),expected);
 assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');assert.equal(await localSession(p),null);
 assert.deepEqual(await storedState(p,id),expected);assert.deepEqual(await savedGuestBasket(p),visitor);
});

async function monitorQuantityTotalWrites(p){
 await p.driver.executeScript('window.__qaTotalWrites=[];window.__qaTotalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==="pila.estado.visitante")window.__qaTotalWrites.push(value);return window.__qaTotalSet.call(this,key,value);};');
}
scenario('quantidade finita com subtotal fora do limite nao altera lista e permite corrigir',async p=>{
 const fixture=await quantityFixture(p),raw=await guestRaw(p),displayed=await visibleBasket(p),total=await p.text('#bTotal');
 await monitorQuantityTotalWrites(p);
 assert.equal(Number.isFinite(1e308),true);
 await editQuantity(p,'banana','1e308');await p.alert(/excede o limite de cálculo do total/);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await p.text('#bTotal'),total);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await editQuantity(p,'banana','2,25');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===2.25,5000);
 assert.deepEqual(await savedGuestBasket(p),quantityEdited(fixture,'banana',2.25));
 await p.waitText('#bTotal','R$ 62,15');assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');
 assert.deepEqual(await savedGuestBasket(p),quantityEdited(fixture,'banana',2.25));await p.waitText('#bTotal','R$ 62,15');
});
scenario('edicao valida soma completa em centavos antes de gravar e preserva grandes totais finitos',async p=>{
 const initial=await quantityFixture(p);
 const fixture={...initial,cesta:initial.cesta.map(i=>({...i,qtd:i.g==='banana'?1e305:3e304,qtdPlena:i.g==='banana'?1e305:3e304}))};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);
 const raw=await guestRaw(p),displayed=await visibleBasket(p),shown=await p.text('#bTotal');
 assert.doesNotMatch(shown,/Infinity|NaN/);
 // Referências independentes do catálogo fictício: Banana econômica 5,49 e café vendido 24,90.
 assert.equal(Number.isFinite(2e305*5.49*100),true);assert.equal(Number.isFinite(3e304*24.90*100),true);
 assert.equal(Number.isFinite((2e305*5.49+3e304*24.90)*100),false);
 await monitorQuantityTotalWrites(p);
 await editQuantity(p,'banana','2e305');await p.alert(/excede o limite de cálculo do total/);await afterDebounce(p);
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),fixture);
 assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await p.text('#bTotal'),shown);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await editQuantity(p,'banana','1.5e305');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===1.5e305,5000);
 const expected=quantityEdited(fixture,'banana',1.5e305);assert.deepEqual(await savedGuestBasket(p),expected);
 const value=await p.text('#bTotal');assert.doesNotMatch(value,/Infinity|NaN/);
 const number=Number(value.replace('R$ ','').replace(',','.'));assert.ok(Number.isFinite(number));
 assert.ok(Math.abs(number-1.5705e306)<=1.5705e306*1e-12,'total independente dentro da precisão Number');
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');
 assert.deepEqual(await savedGuestBasket(p),expected);assert.doesNotMatch(await p.text('#bTotal'),/Infinity|NaN/);
});

scenario('planejamento limpa orcamento de visitante ao criar conta na mesma pagina e restaura valores de cada perfil',async p=>{
 await guest(p);await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.orcamento===1300,5000);
 const visitor=await savedGuestBasket(p);assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 1.300,00');
 await p.driver.executeScript('window.__qaBudgetDocument="mesmo documento"');
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');await p.click('#abaCriar');
 for(const [id,value]of Object.entries({cNome:'Pessoa Orcamento QA',cEmail:'budget@example.test',cSenha:'SenhaQA123!',cSenha2:'SenhaQA123!'}))await p.fill('#'+id,value);
 await p.click('#cAceite');await p.click('#btCriar');await p.element('#orc');
 assert.equal(await p.driver.executeScript('return window.__qaBudgetDocument'),'mesmo documento','troca de perfil não usa recarga para limpar o campo');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),'');
 assert.equal(await (await p.element('#btMontar')).isEnabled(),false);assert.equal(await p.driver.executeScript('return document.getElementById("recOrc").textContent'),'');
 const accounts=await localAccounts(p),id=accounts[0].id;assert.equal(accounts.length,1);
 assert.equal(await storedState(p,id),null);assert.deepEqual(await savedGuestBasket(p),visitor);assert.equal(await localSession(p),id);
 await p.fill('#orc','25075');await p.driver.wait(async()=>(await storedState(p,id))?.orcamento===250.75,5000);
 const account=await storedState(p,id);assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 250,75');
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');await p.click('#btVisitante');await p.element('#orc');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 1.300,00');assert.deepEqual(await savedGuestBasket(p),visitor);
 assert.deepEqual(await storedState(p,id),account);assert.equal(await localSession(p),'visitante');
 await p.click('#sair');await p.element('#abaEntrar');await p.click('#abaEntrar');await p.element('#formEntrar');
 await p.fill('#eEmail','budget@example.test');await p.fill('#eSenha','SenhaQA123!');await p.click('#btEntrar');await p.element('#orc');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 250,75');
 assert.deepEqual(await storedState(p,id),account);assert.deepEqual(await savedGuestBasket(p),visitor);assert.deepEqual(await localAccounts(p),accounts);
 assert.equal(await p.driver.executeScript('return window.__qaBudgetDocument'),'mesmo documento');
});
for(const kind of ['nulo','zero','ausente'])scenario('reler lista com orcamento '+kind+' remove valor anterior sem gravar e permite corrigir',async p=>{
 await guest(p);await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.orcamento===1300,5000);const before=await savedGuestBasket(p),external={...before};
 if(kind==='ausente')delete external.orcamento;else external.orcamento=kind==='zero'?0:null;
 await p.driver.executeScript(`localStorage.setItem("pila.estado.visitante",arguments[0]);window.__qaBudgetWrites=[];window.__qaBudgetSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){if(key==="pila.estado.visitante")window.__qaBudgetWrites.push(value);return window.__qaBudgetSet.call(this,key,value);};`,JSON.stringify(external));
 await p.click('#dobraPerfil summary');await p.click('#v-plano [data-guarda="pessoas"] [data-v="3"]');
 await p.waitText('#salvamentoAviso','alterada em outra aba');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 1.300,00','a cópia externa só deve aparecer após releitura explícita');
 assert.deepEqual(await savedGuestBasket(p),external);
 await p.click('#lerNovamente');await p.alert(/alterações temporárias desta aba serão substituídas/);await savedNoticeHidden(p);await p.element('#orc');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),kind==='zero'?'R$ 0,00':'');
 assert.equal(await (await p.element('#btMontar')).isEnabled(),false);assert.equal(await p.driver.executeScript('return document.getElementById("recOrc").textContent'),'');
 await afterDebounce(p);assert.deepEqual(await p.driver.executeScript('return window.__qaBudgetWrites'),[]);
 assert.deepEqual(await savedGuestBasket(p),external);assert.equal(await localSession(p),'visitante');assert.deepEqual(await localAccounts(p),[]);
 await p.click('[data-guarda="orcAtalho"] [data-v="1300"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p))?.orcamento===1300,5000);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await (await p.element('#btMontar')).isEnabled(),true);
 assert.equal(await p.driver.executeScript('return window.__qaBudgetWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#orc');
 assert.equal(await (await p.element('#orc')).getAttribute('value'),'R$ 1.300,00');assert.deepEqual(await savedGuestBasket(p),before);
});

scenario('busca encontra marca economica exibida na cesta e nao a marca padrao oculta',async p=>{
 const fixture=await quantityFixture(p),raw=await guestRaw(p),displayed=await visibleBasket(p),total=await p.text('#bTotal');
 await monitorQuantityTotalWrites(p);
 for(const query of ['  FEIRA DO DIA  ','feira']){
  await p.fill('#busca',query);assert.deepEqual(await catalogIds(p),['banana']);
  await p.waitText('#catalogo','Feira do Dia');await p.waitText('#catalogo .preco','R$ 5,49');
  assert.equal(await p.text('#catalogo [data-qtd="banana"]'),'1');
 }
 await p.fill('#busca','banana caturra');assert.deepEqual(await catalogIds(p),[]);await p.waitText('#catalogo','Nada encontrado');
 await p.fill('#busca','BANANA');assert.deepEqual(await catalogIds(p),['banana']);await p.waitText('#catalogo','Feira do Dia');
 await p.fill('#busca','melitta');assert.deepEqual(await catalogIds(p),['cafe']);await p.waitText('#catalogo','Melitta tradicional');
 await p.fill('#busca','x');await (await p.element('#busca')).sendKeys(Key.BACK_SPACE);
 assert.deepEqual(await visibleBasket(p),displayed);assert.equal(await p.text('#bTotal'),total);
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),fixture);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await p.driver.navigate().refresh();await p.element('#catalogo [data-qtd="banana"]');
 await p.fill('#busca','feira');assert.deepEqual(await catalogIds(p),['banana']);
 assert.deepEqual(await savedGuestBasket(p),fixture);
});
scenario('marca pesquisada acompanha escolha explicita de filtro e produto fora da cesta sem alterar dados ao consultar',async p=>{
 const fixture=await quantityFixture(p);
 await centeredClick(p,'#abas [data-aba="todos"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).aba==='todos',5000);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await p.fill('#busca','  UNIAO  ');assert.deepEqual(await catalogIds(p),['acucar']);await p.waitText('#catalogo','União refinado');
 assert.equal((await p.driver.findElements({css:'#catalogo [data-qtd="acucar"]'})).length,0);
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 await p.fill('#busca','feira');assert.deepEqual(await catalogIds(p),['banana']);
 await centeredClick(p,'[data-guarda="filtro"] [data-v="caro"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).filtro==='caro',5000);
 const changed=await savedGuestBasket(p);
 assert.deepEqual(changed,{...before,filtro:'caro',ajuste:null,cesta:before.cesta.map(i=>({...i,eco:false}))});
 assert.deepEqual(await catalogIds(p),[],'trocar marca remove correspondência da marca econômica anterior');
 await monitorQuantityTotalWrites(p);
 await p.fill('#busca','  ORGANICA  ');assert.deepEqual(await catalogIds(p),['banana','batata','cenoura','couve']);await p.waitText('#catalogo','Orgânica Vale Verde');
 await p.waitText('#catalogo .preco','R$ 12,90');
 await p.fill('#busca','demerara');assert.deepEqual(await catalogIds(p),['acucar']);await p.waitText('#catalogo','Açúcar demerara');
 await centeredClick(p,'#abas [data-aba="1"]');await p.driver.wait(async()=>(await savedGuestBasket(p)).aba==='1',5000);
 const corridor=await savedGuestBasket(p);assert.deepEqual(corridor,{...changed,aba:'1'});
 await p.driver.executeScript('window.__qaTotalWrites=[]');
 await p.fill('#busca','organica');assert.deepEqual(await catalogIds(p),['banana','batata','cenoura','couve']);
 await p.fill('#busca','melitta');assert.deepEqual(await catalogIds(p),[]);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),corridor);assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 assert.deepEqual(corridor.cesta.map(i=>({g:i.g,qtd:i.qtd,qtdPlena:i.qtdPlena,protegido:i.protegido})),fixture.cesta.map(i=>({g:i.g,qtd:i.qtd,qtdPlena:i.qtdPlena,protegido:i.protegido})));
});

async function marketQuantityFixture(p){
 await quantityFixture(p);await p.click('#troca [data-modo="mercado"]');await p.element('#rotaCorpo');
 await centeredClick(p,'#tiraCorr [data-corr="1"]');await afterDebounce(p);
 return savedGuestBasket(p);
}
async function editMarketQuantity(p,scope,g,value){
 await centeredClick(p,scope+' [data-qtd-merc="'+g+'"]');await p.alert(/Quantidade de/,value);
}
scenario('editar quantidade do item pego na rota aceita virgula pelo teclado e atualiza total sem desmarcar',async p=>{
 const before=await marketQuantityFixture(p),progress=await p.text('#mercPegos');
 const selector='#itensCorredor [data-qtd-merc="banana"]',button=await p.element(selector);
 assert.match(await button.getAttribute('aria-label'),/Editar quantidade de Banana.*kg/);
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',button);
 await button.sendKeys(Key.ENTER);await p.alert(/Quantidade de Banana/,'2,25');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===2.25,5000);
 const expected=quantityEdited(before,'banana',2.25);assert.deepEqual(await savedGuestBasket(p),expected);
 await p.waitText('#bTotal','R$ 12,35');await p.waitText('#mercValor','R$ 12,35');
 assert.equal(await p.text('#mercPegos'),progress);
 assert.equal(await (await p.element('#itensCorredor [data-pega="banana"]')).getAttribute('aria-pressed'),'true');
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtdMerc'),'banana');
 assert.equal(await p.driver.executeScript('return document.activeElement.closest("#itensCorredor")!==null'),true);
 await p.waitText('#itensCorredor .qt','2.25 kg');assert.equal(await localSession(p),'visitante');
 await p.driver.navigate().refresh();await p.element(selector);await p.waitText('#bTotal','R$ 12,35');
 assert.deepEqual(await savedGuestBasket(p),expected);
});
scenario('quantidade na lista inteira preserva nao encontrado corredor aberto e foco apos redesenhar',async p=>{
 await marketQuantityFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);
 await centeredClick(p,'#listaToda [data-faltou="cafe"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='cafe').faltou===true,5000);
 const before=await savedGuestBasket(p),progress=await p.text('#mercPegos'),value=await p.text('#bTotal');
 await editMarketQuantity(p,'#listaToda','cafe','1.5');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='cafe').qtd===1.5,5000);
 const expected=quantityEdited(before,'cafe',1.5);assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.text('#mercPegos'),progress);assert.equal(await p.text('#bTotal'),value);assert.equal(value,'R$ 5,49');
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtdMerc'),'cafe');
 assert.equal(await p.driver.executeScript('return document.activeElement.closest("#listaToda")!==null'),true);
 assert.equal(await (await p.element('#listaToda [data-faltou="cafe"]')).getAttribute('aria-label'),'Desmarcar: Café torrado');
 assert.equal(expected.corredorAtual,before.corredorAtual);
 await p.driver.navigate().refresh();await p.element('#listaToda [data-qtd-merc="cafe"]');
 assert.deepEqual(await savedGuestBasket(p),expected);assert.equal(await p.text('#bTotal'),value);
});
scenario('edicao da rota recusa cancelamento igualdade invalidos e total nao finito e recupera falha de salvamento',async p=>{
 const before=await marketQuantityFixture(p),raw=await guestRaw(p),value=await p.text('#bTotal'),progress=await p.text('#mercPegos');
 await monitorQuantityTotalWrites(p);
 await centeredClick(p,'#itensCorredor [data-qtd-merc="banana"]');const cancel=await p.driver.wait(until.alertIsPresent(),10000);await cancel.dismiss();
 await editMarketQuantity(p,'#itensCorredor','banana',undefined);
 for(const invalid of ['0','-1','abc','Infinity','1e309']){
  await editMarketQuantity(p,'#itensCorredor','banana',invalid);await p.alert(/quantidade válida maior que zero/);
 }
 await editMarketQuantity(p,'#itensCorredor','banana','1e308');await p.alert(/excede o limite de cálculo do total/);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.equal(await p.text('#bTotal'),value);assert.equal(await p.text('#mercPegos'),progress);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await failStateWrites(p);
 await editMarketQuantity(p,'#itensCorredor','banana','2');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 await p.waitText('#bTotal','R$ 10,98');assert.deepEqual(await savedGuestBasket(p),before);
 assert.equal(await p.text('#mercPegos'),progress);assert.equal(await localSession(p),'visitante');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected=quantityEdited(before,'banana',2);assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#itensCorredor [data-qtd-merc="banana"]');
 assert.deepEqual(await savedGuestBasket(p),expected);await p.waitText('#bTotal','R$ 10,98');
});

const corridorUnmarked=(before,n)=>({...before,cesta:before.cesta.map(i=>
 (n===1?['banana','tomate','batata'].includes(i.g):i.g==='cafe')&&(i.pego||i.faltou)?{...i,pego:false,faltou:false}:i)});
scenario('limpar marcacoes do corredor pede confirmacao preserva outros itens e acompanha filtro e recarga',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#rotaSoPendentes');await centeredClick(p,'#dobraLista summary');
 await afterDebounce(p);const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 await centeredClick(p,'#limparMarcacoesCorredor');const cancel=await p.driver.wait(until.alertIsPresent(),10000);await cancel.dismiss();
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#limparMarcacoesCorredor');await p.alert(/Limpar as marcações de pego e não encontrado/);
 const expected=corridorUnmarked(before,1);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.filter(i=>['banana','tomate','batata'].includes(i.g)).every(i=>!i.pego&&!i.faltou),5000);
 assert.deepEqual(await savedGuestBasket(p),expected);assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 assert.equal(await corridorSummary(p),'0 pegos 3 a pegar 0 não encontrados');
 assert.equal(await p.text('#bTotal'),'R$ 0,00');assert.equal(await p.text('#mercPegos'),'0 de 4 itens');
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaTituloCorredor');
 assert.equal(await (await p.element('#limparMarcacoesCorredor')).isEnabled(),false);
 await p.driver.executeScript('document.getElementById("limparMarcacoesCorredor").dispatchEvent(new Event("click",{bubbles:true}));');
 await afterDebounce(p);assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');assert.deepEqual(await savedGuestBasket(p),expected);
});
scenario('limpar corredor resolve flags legadas apenas nele e mantem total de itens pegos fora dele',async p=>{
 const before=await overlappingFlagsFixture(p),raw=await guestRaw(p);
 await monitorQuantityTotalWrites(p);
 await (await p.element('#limparMarcacoesCorredor')).sendKeys(Key.ENTER);await p.alert(/Limpar as marcações/);
 const expected=corridorUnmarked(before,1);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.filter(i=>['banana','tomate','batata'].includes(i.g)).every(i=>!i.pego&&!i.faltou),5000);
 assert.deepEqual(await savedGuestBasket(p),expected);assert.notEqual(await guestRaw(p),raw);
 assert.equal(await corridorSummary(p),'0 pegos 3 a pegar 0 não encontrados');
 assert.equal(await p.text('#mercPegos'),'1 de 4 itens');assert.equal(await p.text('#bTotal'),'R$ 24,90');
 assert.equal(await marketProgress(p),'25%');assert.equal(expected.codigo,before.codigo);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await centeredClick(p,'#tiraCorr [data-corr="6"]');await afterDebounce(p);
 assert.equal(await corridorSummary(p),'1 pego 0 a pegar 0 não encontrados');
 assert.equal(await (await p.element('#limparMarcacoesCorredor')).isEnabled(),true);
});
scenario('limpeza de marcacoes conserva memoria apos falha e retry salva apenas a revisao do corredor',async p=>{
 await pendingRouteFixture(p);const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await failStateWrites(p);
 await centeredClick(p,'#limparMarcacoesCorredor');await p.alert(/Limpar as marcações/);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.equal(await corridorSummary(p),'0 pegos 3 a pegar 0 não encontrados');assert.equal(await p.text('#bTotal'),'R$ 0,00');
 assert.equal(await (await p.element('#limparMarcacoesCorredor')).isEnabled(),false);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected=corridorUnmarked(before,1);assert.deepEqual(await savedGuestBasket(p),expected);
 await p.driver.navigate().refresh();await p.element('#resumoCorredor');assert.deepEqual(await savedGuestBasket(p),expected);
});


scenario('filtro de nao encontrados na lista inteira e independente do corredor e nao grava dados',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#rotaSoPendentes');await centeredClick(p,'#dobraLista summary');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),value=await p.text('#bTotal'),progress=await p.text('#mercPegos');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 await monitorQuantityTotalWrites(p);
 const checkbox=await p.element('#listaSoFaltantes');
 assert.equal(await checkbox.getAttribute('aria-controls'),'listaToda');
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',checkbox);
 await checkbox.sendKeys(Key.SPACE);
 assert.equal(await checkbox.isSelected(),true);assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 await p.waitText('#listaFiltroTexto','1 produto não encontrado.');
 assert.equal(await (await p.element('#listaFiltroTexto')).getAttribute('role'),'status');
 assert.deepEqual(await p.driver.executeScript('return [...document.querySelectorAll("#listaToda > .corredor")].filter(e=>!e.hidden).map(e=>e.querySelector(".numero").textContent)'),['1']);
 assert.deepEqual(await visibleRouteIds(p),['banana'],'filtro da lista inteira não muda os pendentes no corredor');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.equal(await p.text('#bTotal'),value);assert.equal(await p.text('#mercPegos'),progress);
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await checkbox.sendKeys(Key.SPACE);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 await p.waitText('#listaFiltroTexto','Mostrando todos os 4 produtos da lista.');
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('lista filtrada acompanha quantidade desmarcacao e navegacao sem perder contexto e recarga desliga filtro',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');await centeredClick(p,'#listaSoFaltantes');await afterDebounce(p);
 const before=await savedGuestBasket(p);
 await monitorQuantityTotalWrites(p);
 await editMarketQuantity(p,'#listaToda','batata','2,5');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='batata').qtd===2.5,5000);
 const edited=quantityEdited(before,'batata',2.5);assert.deepEqual(await savedGuestBasket(p),edited);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtdMerc'),'batata');
 await centeredClick(p,'#tiraCorr [data-corr="6"]');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),{...edited,corredorAtual:6});
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 const atSix=await savedGuestBasket(p);
 await centeredClick(p,'#listaToda [data-faltou="batata"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='batata').faltou===false,5000);
 const expected={...atSix,cesta:atSix.cesta.map(i=>i.g==='batata'?{...i,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);await p.waitText('#listaFiltroTexto','Nenhum produto marcado como não encontrado.');
 assert.equal(await p.driver.executeScript('return [...document.querySelectorAll("#listaToda > .corredor")].every(e=>e.hidden)'),true);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 assert.equal(atSix.filtro,'vendido');assert.equal(await p.text('#bTotal'),'R$ 9,40');
 const writes=await p.driver.executeScript('return window.__qaTotalWrites.length');assert.equal(writes,3);
 await p.driver.navigate().refresh();await p.element('#listaSoFaltantes');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 assert.deepEqual(await savedGuestBasket(p),expected);
});

scenario('filtro da lista inteira respeita prioridade de pego em flags legadas e vazio nao altera compra',async p=>{
 const fixture=await overlappingFlagsFixture(p,true);await centeredClick(p,'#dobraLista summary');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),value=await p.text('#bTotal'),progress=await p.text('#mercPegos');
 await monitorQuantityTotalWrites(p);
 await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await p.waitText('#listaFiltroTexto','1 produto não encontrado.');
 assert.equal(await p.text('#bTotal'),value);assert.equal(await p.text('#mercPegos'),progress);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#listaSoFaltantes');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 assert.deepEqual(before.cesta,fixture.cesta);
 // Todos sobrepostos são exibidos como pegos: nenhum entra no filtro de não encontrados.
 const all={...before,cesta:before.cesta.map(i=>({...i,pego:true,faltou:true}))};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(all));
 await p.driver.navigate().refresh();await p.element('#listaSoFaltantes');await afterDebounce(p);
 const allBefore=await savedGuestBasket(p);await monitorQuantityTotalWrites(p);await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);await p.waitText('#listaFiltroTexto','Nenhum produto marcado como não encontrado.');
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),allBefore);assert.deepEqual(allBefore.cesta,all.cesta);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

async function focusedRouteAction12(p,scope,attribute,id){
 return p.driver.executeScript('const e=document.activeElement;return !!e&&e.matches("["+arguments[1]+"]")&&e.getAttribute(arguments[1])===arguments[2]&&!!e.closest(arguments[0]);',scope,attribute,id);
}
async function enterRouteAction12(p,scope,attribute,id){
 const button=await p.element(scope+' ['+attribute+'="'+id+'"]');
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',button);
 await button.sendKeys(Key.ENTER);
}
scenario('marcar e desmarcar pelo teclado mantem foco na mesma acao do corredor apos redesenho',async p=>{
 await pendingRouteFixture(p);let expected=await savedGuestBasket(p);
 await monitorQuantityTotalWrites(p);
 for(const [attribute,flags]of [
  ['data-pega',{pego:true,faltou:false}],['data-pega',{pego:false,faltou:false}],
  ['data-faltou',{pego:false,faltou:true}],['data-faltou',{pego:false,faltou:false}]
 ]){
  await enterRouteAction12(p,'#itensCorredor',attribute,'banana');
  expected={...expected,cesta:expected.cesta.map(i=>i.g==='banana'?{...i,...flags}:i)};
  await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),expected);
  assert.equal(await focusedRouteAction12(p,'#itensCorredor',attribute,'banana'),true);
  assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 }
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),4);
 assert.equal(await corridorSummary(p),'1 pego 1 a pegar 1 não encontrado');
 await p.driver.navigate().refresh();await p.element('#itensCorredor');assert.deepEqual(await savedGuestBasket(p),expected);
});

scenario('item ocultado apos marcacao devolve foco ao filtro do contexto sem mudar preferencia ou outros dados',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#rotaSoPendentes');await centeredClick(p,'#dobraLista summary');await centeredClick(p,'#listaSoFaltantes');await afterDebounce(p);
 const before=await savedGuestBasket(p);await monitorQuantityTotalWrites(p);
 await enterRouteAction12(p,'#itensCorredor','data-pega','banana');await afterDebounce(p);
 const marked={...before,cesta:before.cesta.map(i=>i.g==='banana'?{...i,pego:true,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),marked);
 assert.deepEqual(await visibleRouteIds(p),[]);assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaSoPendentes');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 await (await p.element('#rotaSoPendentes')).sendKeys(Key.SPACE);
 assert.deepEqual(await visibleRouteIds(p),['banana','batata','tomate']);
 await enterRouteAction12(p,'#listaToda','data-faltou','batata');await afterDebounce(p);
 const cleared={...marked,cesta:marked.cesta.map(i=>i.g==='batata'?{...i,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),cleared);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);await p.waitText('#listaFiltroTexto','Nenhum produto marcado como não encontrado.');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaSoFaltantes');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 await (await p.element('#listaSoFaltantes')).sendKeys(Key.SPACE);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),cleared);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2,'alternar filtro e restaurar foco nao grava');
 // Fixture usa vendido, sem eco: Banana caturra 6,90 + Tomate italiano 9,40.
 assert.equal(cleared.filtro,'vendido');
 assert.equal(await p.text('#itensCorredor [data-pega="banana"] .vl'),'R$ 6,90');
 assert.equal(await p.text('#itensCorredor [data-pega="tomate"] .vl'),'R$ 9,40');
 assert.equal(await p.text('#bTotal'),'R$ 16,30');
 await p.driver.navigate().refresh();await p.element('#listaSoFaltantes');assert.deepEqual(await savedGuestBasket(p),cleared);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
});

scenario('marcacao na lista inteira preserva contexto foco e metadados mesmo com falha de escrita e retry',async p=>{
 await overlappingFlagsFixture(p,true);await centeredClick(p,'#dobraLista summary');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await failStateWrites(p);
 await enterRouteAction12(p,'#listaToda','data-faltou','batata');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.equal(await focusedRouteAction12(p,'#listaToda','data-faltou','batata'),true,'nao foca copia do mesmo produto no corredor');
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.equal(await p.text('#bTotal'),'R$ 9,40');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected={...before,cesta:before.cesta.map(i=>i.g==='batata'?{...i,pego:false,faltou:true}:i)};
 assert.deepEqual(await savedGuestBasket(p),expected);
 await enterRouteAction12(p,'#listaToda','data-pega','batata');await afterDebounce(p);
 const taken={...expected,cesta:expected.cesta.map(i=>i.g==='batata'?{...i,pego:true,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),taken);assert.equal(await focusedRouteAction12(p,'#listaToda','data-pega','batata'),true);
 await p.driver.navigate().refresh();await p.element('#listaToda');assert.deepEqual(await savedGuestBasket(p),taken);
});

scenario('busca da lista inteira combina nome marca e nao encontrados sem gravar preferencias',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 const input=await p.element('#listaBusca');
 assert.equal(await input.getAttribute('type'),'search');
 assert.equal(await input.getAttribute('aria-controls'),'listaToda');
 await p.fill('#listaBusca','  CAFE  ');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['cafe']);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 await p.waitText('#listaFiltroTexto','1 de 4 produtos nesta busca');
 assert.equal(await p.driver.executeScript('return [...document.querySelectorAll("#listaToda > .corredor")].filter(e=>!e.hidden).length'),1);
 await p.fill('#listaBusca','ITALIANO');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['tomate']);
 await p.fill('#listaBusca','batata');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);await p.waitText('#listaFiltroTexto','somente não encontrados');
 await p.fill('#listaBusca','cafe');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 await p.waitText('#listaFiltroTexto','Nenhum produto nesta busca');
 await centeredClick(p,'#listaLimparBusca');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 await centeredClick(p,'#rotaSoPendentes');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 await centeredClick(p,'#listaSoFaltantes');await p.fill('#listaBusca','<img src=x onerror=alert(1)>');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#listaFiltroTexto img").length'),0);
 await centeredClick(p,'#listaLimparBusca');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe','tomate']);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});
scenario('busca usa marca economica exibida e sobrevive quantidade corredor e recarga sem persistir consulta',async p=>{
 await marketQuantityFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p);
 await p.fill('#listaBusca','Feira do Dia');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await p.fill('#listaBusca','caturra');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 await p.fill('#listaBusca','FEIRA');await editMarketQuantity(p,'#listaToda','banana','2,25');
 const expected=quantityEdited(before,'banana',2.25);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta[0].qtd===2.25,5000);
 assert.deepEqual(await savedGuestBasket(p),expected);assert.equal(await p.text('#bTotal'),'R$ 12,35');
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'FEIRA');
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtdMerc'),'banana');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await centeredClick(p,'#tiraCorr [data-corr="6"]');await afterDebounce(p);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'FEIRA');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 const navigated=await savedGuestBasket(p);assert.deepEqual(navigated,{...expected,corredorAtual:6});
 await p.driver.navigate().refresh();await p.element('#listaBusca');await afterDebounce(p);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','cafe']);
 assert.deepEqual(await savedGuestBasket(p),navigated);
});
scenario('busca combinada respeita prioridade de flags legadas e erro de salvamento sem perder consulta',async p=>{
 await overlappingFlagsFixture(p,true);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await p.fill('#listaBusca','tomate');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[],'pego prevalece sobre faltou nas flags sobrepostas');
 await p.fill('#listaBusca','banana');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await failStateWrites(p);await centeredClick(p,'#listaToda [data-faltou="banana"]');
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'banana');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaSoFaltantes');
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected={...before,cesta:before.cesta.map(i=>i.g==='banana'?{...i,pego:false,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),expected);
 await centeredClick(p,'#listaSoFaltantes');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'banana');
 await p.driver.navigate().refresh();await p.element('#listaBusca');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
});

async function downloadedSlice14(p){
 const before=new Set(await readdir(p.downloadDir));let file;
 await centeredClick(p,'#listaBaixarTxt');await p.waitText('#listaRecorteTexto','Download do recorte solicitado');
 await p.driver.wait(async()=>{
  for(const name of await readdir(p.downloadDir)){
   if(before.has(name)||!name.endsWith('.txt'))continue;
   const path=join(p.downloadDir,name);try{await readFile(path,'utf8');file=path;return true;}catch{}
  }
  return false;
 },10000,'recorte TXT concluido pelo Chrome');
 return readFile(file,'utf8');
}
scenario('recorte TXT acompanha busca e nao encontrados com subtotal proprio sem ler ou gravar Storage',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),progress=await p.text('#mercPegos'),value=await p.text('#bTotal');
 await monitorQuantityTotalWrites(p);await p.fill('#listaBusca','  BATATA  ');await centeredClick(p,'#listaSoFaltantes');
 await centeredClick(p,'#rotaSoPendentes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 await p.driver.executeScript(`window.__qaSliceRead=Storage.prototype.getItem;window.__qaSliceReads=0;
 Storage.prototype.getItem=function(key){if(this===localStorage){window.__qaSliceReads++;throw new DOMException("QA leitura","SecurityError");}return window.__qaSliceRead.call(this,key);};`);
 try{
  assert.equal(await downloadedSlice14(p),[
   'PILA — Recorte da lista de compras','Produtos no recorte: 1 de 4','Busca por nome ou marca: ativa','Somente não encontrados: sim',
   'Consulta parcial; não indica compra concluída.','','Corredor 1 — Hortifruti',
   '- Batata | 1 kg | Batata inglesa lavada | R$ 5,80 | não encontrado','',
   'Subtotal do recorte: R$ 5,80','Valores do catálogo fictício. Não confirma preço ou pagamento.',''
  ].join('\n'));
  assert.equal(await p.driver.executeScript('return window.__qaSliceReads'),0);
 }finally{await p.driver.executeScript('Storage.prototype.getItem=window.__qaSliceRead');}
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'  BATATA  ');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.equal(await p.text('#mercPegos'),progress);assert.equal(await p.text('#bTotal'),value);
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#listaLimparBusca');assert.equal(await p.driver.executeScript('return document.getElementById("listaRecorteTexto").textContent'),'');
 await centeredClick(p,'#listaSoFaltantes');const all=await downloadedSlice14(p);
 assert.match(all,/Produtos no recorte: 4 de 4/);
 assert.match(all,/- Banana \| 1 kg \| Banana caturra \| R\$ 6,90 \| a pegar/);
 assert.match(all,/- Tomate \| 1 kg \| Tomate italiano \| R\$ 9,40 \| pego/);
 assert.match(all,/Corredor 6 — Mercearia doce/);assert.match(all,/Subtotal do recorte: R\$ 47,00/);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
 assert.deepEqual(await savedGuestBasket(p),before);
});
scenario('recorte TXT usa quantidade e marca da edicao em memoria sem limpar erro de salvamento',async p=>{
 await marketQuantityFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 await p.fill('#listaBusca','Feira do Dia');await failStateWrites(p);
 await editMarketQuantity(p,'#listaToda','banana','2,25');await p.waitText('#salvamentoAviso','Não foi possível salvar');
 const text=await downloadedSlice14(p);
 assert.match(text,/Produtos no recorte: 1 de 2/);
 assert.match(text,/- Banana \| 2,25 kg \| Feira do Dia \| R\$ 12,35 \| pego/);
 assert.match(text,/Subtotal do recorte: R\$ 12,35/);assert.doesNotMatch(text,/Café torrado/);
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.equal(await p.driver.executeScript('return document.getElementById("salvamentoAviso").hidden'),false);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'Feira do Dia');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected=quantityEdited(before,'banana',2.25);assert.deepEqual(await savedGuestBasket(p),expected);
 await p.driver.navigate().refresh();await p.element('#listaBusca');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'');
});
scenario('recorte vazio bloqueia download e falha de URL permite nova tentativa sem alterar flags legadas',async p=>{
 await overlappingFlagsFixture(p,true);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 await p.fill('#listaBusca','tomate');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),false);
 const files=await readdir(p.downloadDir);
 await p.driver.executeScript('document.getElementById("listaBaixarTxt").dispatchEvent(new Event("click",{bubbles:true}))');
 await p.waitText('#listaRecorteTexto','Nenhum produto nesta consulta');
 assert.deepEqual(await readdir(p.downloadDir),files);
 await centeredClick(p,'#listaSoFaltantes');assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),true);
 assert.equal(await p.driver.executeScript('return document.getElementById("listaRecorteTexto").textContent'),'');
 await p.driver.executeScript('window.__qaSliceURL=URL.createObjectURL;URL.createObjectURL=()=>{throw Error("QA download indisponível")}');
 try{
  await centeredClick(p,'#listaBaixarTxt');await p.waitText('#listaRecorteTexto','Não foi possível baixar o recorte');
  assert.deepEqual(await readdir(p.downloadDir),files);
 }finally{await p.driver.executeScript('URL.createObjectURL=window.__qaSliceURL');}
 const text=await downloadedSlice14(p);
 assert.match(text,/- Tomate \| 1 kg \| Tomate italiano \| R\$ 9,40 \| pego/,'pego prevalece nas flags sobrepostas');
 assert.doesNotMatch(text,/\| não encontrado/);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
});


async function enterCorridor15(p,selector){
 const button=await p.element(selector);
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',button);
 await button.sendKeys(Key.ENTER);
}
async function assertCorridorFocus15(p,n){
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'rotaTituloCorredor');
 assert.equal(await (await p.element('#tiraCorr [aria-current="true"]')).getAttribute('data-corr'),String(n));
}
scenario('trocar corredor por anterior proximo e selecao direta restaura foco sem alterar itens ou duplicar gravacoes',async p=>{
 await pendingRouteFixture(p);const before=await savedGuestBasket(p);
 await monitorQuantityTotalWrites(p);
 let writes=0;
 for(const [selector,n] of [['#corrProx',6],['#corrAnt',1],['#tiraCorr [data-corr="6"]',6],['#tiraCorr [data-corr="1"]',1]]){
  await enterCorridor15(p,selector);await assertCorridorFocus15(p,n);await afterDebounce(p);
  assert.deepEqual(await savedGuestBasket(p),{...before,corredorAtual:n});
  assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),++writes,'uma gravação existente por troca, sem gravação extra de foco');
  assert.equal(await p.text('#bTotal'),'R$ 9,40');assert.equal(await p.text('#mercPegos'),'1 de 4 itens');
  assert.deepEqual(await visibleRouteIds(p),n===1?['banana','batata','tomate']:['cafe']);
 }
 await p.driver.navigate().refresh();await p.element('#rotaTituloCorredor');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
});
scenario('trocar corredor mantem filtros lista aberta flags legadas e foco mesmo com falha de salvamento e retry',async p=>{
 await overlappingFlagsFixture(p,true);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);
 await p.fill('#listaBusca','banana');await centeredClick(p,'#listaSoFaltantes');await centeredClick(p,'#rotaSoPendentes');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await failStateWrites(p);
 await enterCorridor15(p,'#corrProx');await assertCorridorFocus15(p,6);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'banana');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.equal(await p.driver.executeScript('return document.getElementById("dobraLista").open'),true);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);assert.deepEqual(await visibleRouteIds(p),['cafe']);
 assert.equal(await p.text('#bTotal'),'R$ 15,20');assert.equal(await p.text('#mercPegos'),'2 de 4 itens');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected={...before,corredorAtual:6};assert.deepEqual(await savedGuestBasket(p),expected);
 await enterCorridor15(p,'#corrAnt');await assertCorridorFocus15(p,1);await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'banana');
 assert.deepEqual(await visibleRouteIds(p),[]);assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana']);
 await p.driver.navigate().refresh();await p.element('#rotaSoPendentes');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),false);
});


async function marketBrandFixture16(p,filtro='vendido',restricoes=['gluten','lactose','carne']){
 const initial=await pendingRouteFixture(p),fixture={...initial,filtro,restricoes,abreBusca:true};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#buscaMerc');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),fixture);return fixture;
}
const marketFoundIds16=p=>p.driver.executeScript('return [...document.querySelectorAll("#resBuscaMerc [data-addmerc]")].map(b=>b.dataset.addmerc)');
scenario('busca de item esquecido encontra marca exibida sem acentos respeita restricoes e nao grava ao consultar',async p=>{
 const before=await marketBrandFixture16(p),raw=await guestRaw(p);
 const memory=await p.driver.executeScript('return structuredClone(S)'),progress=await p.text('#mercPegos'),value=await p.text('#mercValor');
 assert.equal(await (await p.element('#buscaMerc')).getAccessibleName(),'Buscar produto ou marca para adicionar');
 await monitorQuantityTotalWrites(p);
 await p.driver.executeScript('window.__qaBrandGet=Storage.prototype.getItem;window.__qaBrandReads=0;Storage.prototype.getItem=function(key){if(this===localStorage){window.__qaBrandReads++;throw new DOMException("QA leitura","SecurityError")}return window.__qaBrandGet.call(this,key)}');
 try{
  for(const query of ['  UNIAO  ','União','UNIA\u0303O']){
   await p.fill('#buscaMerc',query);assert.deepEqual(await marketFoundIds16(p),['acucar']);
   await p.waitText('#resBuscaMerc','União refinado');await p.waitText('#resBuscaMerc','R$ 5,90');
  }
  await p.fill('#buscaMerc','  aCUCAR  ');assert.deepEqual(await marketFoundIds16(p),['acucar']);
  await p.fill('#buscaMerc','PIÁ');assert.deepEqual(await marketFoundIds16(p),['leite_zl']);
  await p.waitText('#resBuscaMerc','Piá Zero Lactose');
  for(const query of ['Melitta','Pullman','Pantene']){
   await p.fill('#buscaMerc',query);assert.deepEqual(await marketFoundIds16(p),[]);
   await p.waitText('#resBuscaMerc','Nada com');
  }
  await p.fill('#buscaMerc','SEDA');assert.deepEqual(await marketFoundIds16(p),['shampoo']);await p.waitText('#resBuscaMerc','R$ 16,90');
  await p.fill('#buscaMerc','x');assert.deepEqual(await marketFoundIds16(p),[]);assert.equal(await p.driver.executeScript('return document.getElementById("resBuscaMerc").textContent'),'');
  const literal='<img src=x onerror=alert(1)>';await p.fill('#buscaMerc',literal);
  await p.waitText('#resBuscaMerc',literal);
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("#resBuscaMerc img").length'),0);
  assert.equal(await p.driver.executeScript('return window.__qaBrandReads'),0);
  assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
  const current=await p.driver.executeScript('return structuredClone(S)');
  assert.deepEqual(current,{...memory,buscaMerc:literal});
 }finally{await p.driver.executeScript('Storage.prototype.getItem=window.__qaBrandGet');}
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.equal(await p.text('#mercPegos'),progress);assert.equal(await p.text('#mercValor'),value);
});
scenario('marca escolhida no mercado permite adicionar item e recuperar falha de salvamento sem duplicar',async p=>{
 const before=await marketBrandFixture16(p,'caro',[]),raw=await guestRaw(p);
 const planned=await p.driver.executeScript('return total()'),value=await p.text('#mercValor');
 await p.fill('#buscaMerc','Seda');assert.deepEqual(await marketFoundIds16(p),[]);
 await p.fill('#buscaMerc','Pantene');assert.deepEqual(await marketFoundIds16(p),['shampoo']);
 await p.waitText('#resBuscaMerc','Pantene Pro-V');await p.waitText('#resBuscaMerc','R$ 34,90');
 await monitorQuantityTotalWrites(p);await failStateWrites(p);
 await centeredClick(p,'#resBuscaMerc [data-addmerc="shampoo"]');
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 await p.waitText('#rotaTituloCorredor','Higiene');
 const added={g:'shampoo',qtd:1,qtdPlena:1,protegido:false,trocado:null,eco:false,daReceita:false};
 const expected={...before,cesta:[...before.cesta,added],corredorAtual:10,buscaMerc:'Pantene'};
 const memory=await p.driver.executeScript('const {busca,...resto}=S;return structuredClone(resto)');
 assert.deepEqual(memory,expected);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.ok(Math.abs((await p.driver.executeScript('return total()'))-(planned+34.90))<1e-9);
 assert.equal(await p.text('#mercValor'),value);
 assert.deepEqual(await marketFoundIds16(p),[]);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#buscaMerc');await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#buscaMerc')).getAttribute('value'),'Pantene');
 assert.deepEqual(await marketFoundIds16(p),[]);
 assert.deepEqual(await visibleRouteIds(p),['shampoo']);
 assert.equal(await p.text('#mercValor'),value);
});


scenario('adicionar pela busca com Enter transfere o foco ao produto na rota',async p=>{
 const before=await marketBrandFixture16(p,'caro',[]);
 await monitorQuantityTotalWrites(p);
 await p.fill('#buscaMerc','Pantene');
 const add=await p.element('#resBuscaMerc [data-addmerc="shampoo"]');
 await add.sendKeys(Key.ENTER);
 await p.waitText('#rotaTituloCorredor','Higiene');
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.pega'),'shampoo');
 assert.deepEqual(await visibleRouteIds(p),['shampoo']);
 assert.equal(await (await p.element('#buscaMerc')).getAttribute('value'),'Pantene');
 assert.deepEqual(await marketFoundIds16(p),[]);
 await afterDebounce(p);
 const expected={...before,corredorAtual:10,buscaMerc:'Pantene',cesta:[...before.cesta,{g:'shampoo',qtd:1,qtdPlena:1,protegido:false,trocado:null,eco:false,daReceita:false}]};
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
});


scenario('busca de item esquecido informa minimo e quantidade de resultados sem gravar',async p=>{
 const before=await marketBrandFixture16(p,'caro',[]);
 await monitorQuantityTotalWrites(p);
 const input=await p.element('#buscaMerc');
 assert.equal(await input.getAttribute('aria-describedby'),'buscaMercStatus');
 assert.equal(await (await p.element('#buscaMercStatus')).getAttribute('role'),'status');
 await p.waitText('#buscaMercStatus','Digite pelo menos 2 caracteres.');
 await p.fill('#buscaMerc','Pantene');
 await p.waitText('#buscaMercStatus','1 produto encontrado.');
 assert.deepEqual(await marketFoundIds16(p),['shampoo']);
 await p.fill('#buscaMerc','inexistente QA 867');
 await p.waitText('#buscaMercStatus','0 produtos encontrados.');
 assert.deepEqual(await marketFoundIds16(p),[]);
 await p.fill('#buscaMerc','x');
 await p.waitText('#buscaMercStatus','Digite pelo menos 2 caracteres.');
 assert.deepEqual(await marketFoundIds16(p),[]);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'buscaMerc');
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});


scenario('limpar busca de itens esquecidos por teclado preserva a cesta e devolve foco',async p=>{
 const before=await marketBrandFixture16(p,'caro',[]);
 const visible=await visibleRouteIds(p),total=await p.text('#mercValor');
 await monitorQuantityTotalWrites(p);
 const button=await p.element('#mercLimparBusca');
 assert.equal(await button.isEnabled(),false);
 await p.fill('#buscaMerc','Pantene');
 assert.equal(await button.isEnabled(),true);
 assert.deepEqual(await marketFoundIds16(p),['shampoo']);
 await button.sendKeys(Key.ENTER);
 const input=await p.element('#buscaMerc');
 assert.equal(await input.getAttribute('value'),'');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'buscaMerc');
 assert.equal(await button.isEnabled(),false);
 assert.deepEqual(await marketFoundIds16(p),[]);
 await p.waitText('#buscaMercStatus','Digite pelo menos 2 caracteres.');
 await p.fill('#buscaMerc','Pantene');
 assert.deepEqual(await marketFoundIds16(p),['shampoo']);
 assert.deepEqual(await visibleRouteIds(p),visible);
 assert.equal(await p.text('#mercValor'),total);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});


scenario('restaurar paineis abertos da rota nao grava e alternar pelo teclado persiste',async p=>{
 const before=await marketBrandFixture16(p,'caro',[]);
 await (await p.element('#dobraLista > summary')).sendKeys(Key.ENTER);
 const bothOpen={...before,abreLista:true};
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),bothOpen);
 await monitorQuantityTotalWrites(p);

 await p.driver.executeScript('location.hash="#/onde"');
 await p.element('#v-onde.ativa');
 await p.driver.executeScript('location.hash="#/mercado/rota"');
 await p.element('#v-rota.ativa #dobraBusca[open] #buscaMerc');
 await p.element('#v-rota.ativa #dobraLista[open] #listaBusca');
 await afterDebounce(p);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 assert.deepEqual(await savedGuestBasket(p),bothOpen);

 await (await p.element('#dobraBusca > summary')).sendKeys(Key.ENTER);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreBusca===false,5000);
 assert.deepEqual(await savedGuestBasket(p),{...bothOpen,abreBusca:false});
 await (await p.element('#dobraLista > summary')).sendKeys(Key.ENTER);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===false,5000);
 assert.deepEqual(await savedGuestBasket(p),{...bothOpen,abreBusca:false,abreLista:false});
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2);
});


scenario('subtotal estimado da lista inteira acompanha o recorte sem alterar a cesta',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),planned=await p.text('#bTotal'),progress=await p.text('#mercPegos');
 await monitorQuantityTotalWrites(p);
 await p.waitText('#listaSubtotalRecorte','Subtotal estimado do recorte: R$ 47,00');
 await p.fill('#listaBusca','Batata');
 await p.waitText('#listaSubtotalRecorte','Subtotal estimado do recorte: R$ 5,80');
 await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 const subtotal=(await p.text('#listaSubtotalRecorte')).split(': ')[1];
 assert.equal(subtotal,'R$ 5,80');
 assert.ok((await downloadedSlice14(p)).includes('Subtotal do recorte: '+subtotal));
 await p.fill('#listaBusca','Café');
 await p.waitText('#listaSubtotalRecorte','Subtotal estimado do recorte: R$ 0,00');
 await centeredClick(p,'#listaLimparBusca');
 await p.waitText('#listaSubtotalRecorte','Subtotal estimado do recorte: R$ 5,80');
 await centeredClick(p,'#listaSoFaltantes');
 await p.waitText('#listaSubtotalRecorte','Subtotal estimado do recorte: R$ 47,00');
 assert.equal(await p.text('#bTotal'),planned);assert.equal(await p.text('#mercPegos'),progress);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});


scenario('copia o mesmo recorte do TXT e oferece download se clipboard falhar',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),total=await p.text('#bTotal');
 await monitorQuantityTotalWrites(p);
 await p.fill('#listaBusca','Batata');await centeredClick(p,'#listaSoFaltantes');
 await p.driver.executeScript('window.__qaSliceClipboard=[];Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{if(window.__qaSliceClipboardDenied)throw new Error("QA");window.__qaSliceClipboard.push(text);}}});');
 const button=await p.element('#listaCopiarTxt');
 await button.sendKeys(Key.ENTER);await p.waitText('#listaRecorteTexto','Recorte copiado.');
 assert.equal(await p.driver.executeScript('return window.__qaSliceClipboard[0]'),await downloadedSlice14(p));
 await p.driver.executeScript('window.__qaSliceClipboardDenied=true');
 await centeredClick(p,'#listaCopiarTxt');await p.waitText('#listaRecorteTexto','Use Baixar recorte visível (.txt).');
 assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),true);
 await p.fill('#listaBusca','Café');
 assert.equal(await button.isEnabled(),false);
 assert.equal(await p.driver.executeScript('return window.__qaSliceClipboard.length'),1);
 assert.equal(await p.text('#bTotal'),total);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('conclusao antiga de clipboard nao substitui o resultado da tentativa mais recente',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p);await monitorQuantityTotalWrites(p);
 await p.fill('#listaBusca','Batata');
 await p.driver.executeScript('window.__qaClipboardQueue=[];Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:text=>new Promise((resolve,reject)=>window.__qaClipboardQueue.push({text,resolve,reject}))}});');
 await centeredClick(p,'#listaCopiarTxt');
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaClipboardQueue.length===1'),5000);
 await centeredClick(p,'#listaCopiarTxt');
 await p.driver.wait(()=>p.driver.executeScript('return window.__qaClipboardQueue.length===2'),5000);
 assert.equal(await p.driver.executeScript('return window.__qaClipboardQueue[0].text===window.__qaClipboardQueue[1].text'),true);
 await p.driver.executeScript('window.__qaClipboardQueue[1].resolve()');
 await p.waitText('#listaRecorteTexto','Recorte copiado.');
 await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.__qaClipboardQueue[0].reject(new Error("QA tentativa anterior"));setTimeout(()=>done(true),0)');
 assert.equal(await p.text('#listaRecorteTexto'),'Recorte copiado.');
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('remover da lista inteira exige confirmacao mantem filtros e preserva outros produtos',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 await p.fill('#listaBusca','Batata');await centeredClick(p,'#listaSoFaltantes');
 const before=await savedGuestBasket(p),raw=await guestRaw(p),total=await p.text('#mercValor');
 await monitorQuantityTotalWrites(p);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#itensCorredor [data-remover-lista]").length'),0);
 const button=await p.element('#listaToda [data-remover-lista="batata"]');
 assert.equal(await button.getAttribute('aria-label'),'Remover Batata da lista');
 await button.sendKeys(Key.ENTER);
 const cancel=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await cancel.getText(),/Remover Batata da lista/);await cancel.dismiss();
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#listaToda [data-remover-lista="batata"]');await p.alert(/Remover Batata da lista/);
 const expected={...before,cesta:before.cesta.filter(i=>i.g!=='batata')};
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.length===3,5000);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'Batata');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),false);
 await p.waitText('#listaSubtotalRecorte','R$ 0,00');
 assert.ok((await p.text('#mercValor')).startsWith(total.split(' · ')[0]));
 await p.waitText('#mercPegos','1 de 3 itens');
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa');
 assert.deepEqual((await savedGuestBasket(p)).cesta,expected.cesta);
});

scenario('remocao recalcula corredor e lista vazia sem manter totais ou acoes antigas',async p=>{
 await pendingRouteFixture(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,abreLista:true,cesta:initial.cesta.filter(i=>['banana','cafe'].includes(i.g)).map(i=>i.g==='cafe'?{...i,pego:true}:i)};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaBusca');await afterDebounce(p);
 const before=await savedGuestBasket(p);await monitorQuantityTotalWrites(p);
 await centeredClick(p,'#listaToda [data-remover-lista="banana"]');await p.alert(/Remover Banana/);
 await p.waitText('#rotaTituloCorredor','Mercearia doce');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.length===1,5000);
 const one={...before,corredorAtual:6,cesta:before.cesta.filter(i=>i.g==='cafe')};
 assert.deepEqual(await savedGuestBasket(p),one);assert.deepEqual(await visibleRouteIds(p),['cafe']);
 await p.waitText('#mercPegos','1 de 1 itens');assert.notEqual(await p.text('#bTotal'),'R$ 0,00');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 await centeredClick(p,'#listaToda [data-remover-lista="cafe"]');await p.alert(/Remover Café/);
 await p.waitText('#rotaCorpo','Sua lista está vazia.');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.length===0,5000);
 assert.deepEqual(await savedGuestBasket(p),{...one,cesta:[]});
 await p.waitText('#mercPegos','0 de 0 itens');await p.waitText('#mercValor','R$ 0,00');await p.waitText('#bTotal','R$ 0,00');
 assert.equal(await p.driver.executeScript('return document.activeElement.getAttribute("data-rota")'),'#/casa/plano');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#rotaCorpo [data-remover-lista],#rotaCorpo [data-pega]").length'),0);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2);
});

scenario('remocao com falha de gravacao preserva lista salva e permite retry sem duplicar',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 await failStateWrites(p);
 await centeredClick(p,'#listaToda [data-remover-lista="tomate"]');await p.alert(/Remover Tomate/);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['banana','batata','cafe']);
 await p.waitText('#mercPegos','0 de 3 itens');await p.waitText('#mercValor','R$ 0,00');
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected={...before,cesta:before.cesta.filter(i=>i.g!=='tomate')};
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa');
 assert.deepEqual((await savedGuestBasket(p)).cesta,expected.cesta);
});

scenario('remover nao encontrados visiveis respeita busca filtros prioridade e confirmacao',async p=>{
 await pendingRouteFixture(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,abreLista:true,cesta:initial.cesta.map(i=>i.g==='banana'?{...i,faltou:true}:i.g==='tomate'?{...i,pego:true,faltou:true}:i.g==='cafe'?{...i,faltou:true}:i)};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaBusca');await afterDebounce(p);
 await p.fill('#listaBusca','Banana');await centeredClick(p,'#rotaSoPendentes');
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 assert.equal(await (await p.element('#listaRemoverFaltantes')).isEnabled(),true);
 assert.equal(await (await p.element('#listaRemoverFaltantes')).getAttribute('aria-describedby'),'listaRemocaoAjuda');
 await (await p.element('#listaRemoverFaltantes')).sendKeys(Key.ENTER);
 const cancel=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await cancel.getText(),/Remover 1 produto/);await cancel.dismiss();
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#listaRemoverFaltantes');await p.alert(/Remover 1 produto/);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.length===3,5000);
 const one={...before,cesta:before.cesta.filter(i=>i.g!=='banana')};assert.deepEqual(await savedGuestBasket(p),one);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'Banana');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.equal(await (await p.element('#listaRemoverFaltantes')).isEnabled(),false);
 await p.fill('#listaBusca','Tomate');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['tomate']);
 assert.equal(await (await p.element('#listaRemoverFaltantes')).isEnabled(),false,'pego tem prioridade sobre a marca legada faltou');
 await centeredClick(p,'#listaLimparBusca');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata','cafe']);
 await centeredClick(p,'#listaRemoverFaltantes');await p.alert(/Remover 2 produto/);
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.length===1,5000);
 const expected={...one,cesta:one.cesta.filter(i=>i.g==='tomate')};assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaRemoverFaltantes')).isEnabled(),false);
 await p.waitText('#mercPegos','1 de 1 itens');assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa');assert.deepEqual((await savedGuestBasket(p)).cesta,expected.cesta);
});

scenario('remocao em lote com falha preserva lista salva e retry esvazia com uma gravacao',async p=>{
 await pendingRouteFixture(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,abreLista:true,cesta:initial.cesta.filter(i=>['banana','cafe'].includes(i.g)).map(i=>({...i,pego:false,faltou:true}))};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaBusca');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);await failStateWrites(p);
 await centeredClick(p,'#listaRemoverFaltantes');await p.alert(/Remover 2 produto/);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 await p.waitText('#rotaCorpo','Sua lista está vazia.');
 await p.waitText('#mercPegos','0 de 0 itens');await p.waitText('#mercValor','R$ 0,00');await p.waitText('#bTotal','R$ 0,00');
 assert.equal(await p.driver.executeScript('return document.activeElement.getAttribute("data-rota")'),'#/casa/plano');
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("#rotaCorpo [data-remover-lista],#rotaCorpo [data-pega],#listaRemoverFaltantes").length'),0);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 assert.deepEqual(await savedGuestBasket(p),{...before,cesta:[]});assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#v-plano.ativa');
 assert.equal(await p.driver.executeScript('return location.hash'),'#/casa/plano');
 assert.deepEqual((await savedGuestBasket(p)).cesta,[]);
});

scenario('limpar filtros da lista inteira restaura recorte foco e acoes sem alterar compra ou corredor',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),total=await p.text('#mercValor');
 await monitorQuantityTotalWrites(p);
 assert.equal(await (await p.element('#listaLimparFiltros')).isEnabled(),false);
 await centeredClick(p,'#rotaSoPendentes');
 const route=await visibleRouteIds(p);
 await p.fill('#listaBusca','Produto inexistente QA');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),false);
 assert.equal(await (await p.element('#listaLimparFiltros')).isEnabled(),true);
 await (await p.element('#listaLimparFiltros')).sendKeys(Key.ENTER);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.deepEqual(await visibleRouteIds(p),route);
 const ids=await p.driver.executeScript('return [...document.querySelectorAll("#listaToda [data-pega]")].map(el=>el.dataset.pega).sort()');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),ids);
 assert.equal(ids.length,before.cesta.length);
 await p.waitText('#listaFiltroTexto','Mostrando todos os '+before.cesta.length+' produtos da lista.');
 assert.equal(await (await p.element('#listaLimparFiltros')).isEnabled(),false);
 assert.equal(await (await p.element('#listaBaixarTxt')).isEnabled(),true);
 assert.equal(await (await p.element('#listaCopiarTxt')).isEnabled(),true);
 assert.equal(await p.text('#mercValor'),total);
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 // Também funciona quando somente a busca ou somente o filtro está ativo.
 await p.fill('#listaBusca','Batata');await centeredClick(p,'#listaLimparFiltros');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),ids);
 await centeredClick(p,'#listaSoFaltantes');await centeredClick(p,'#listaLimparFiltros');
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),ids);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('falha ao iniciar download remove link temporario e permite nova tentativa sem gravar',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 await p.fill('#listaBusca','Batata');
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 await p.driver.executeScript(`
  window.__qaAnchorClick=HTMLAnchorElement.prototype.click;
  window.__qaRevoke=URL.revokeObjectURL;window.__qaRevoked=[];
  URL.revokeObjectURL=function(url){window.__qaRevoked.push(url);return window.__qaRevoke.call(this,url);};
  HTMLAnchorElement.prototype.click=function(){if(this.download==='pila-recorte-da-lista.txt')throw Error('QA inicio do download bloqueado');return window.__qaAnchorClick.call(this);};
 `);
 try{
  await centeredClick(p,'#listaBaixarTxt');await p.waitText('#listaRecorteTexto','Não foi possível baixar o recorte');
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
  assert.equal(await p.driver.executeScript('return window.__qaRevoked.length'),1);
  assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
  assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
  assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 }finally{await p.driver.executeScript('HTMLAnchorElement.prototype.click=window.__qaAnchorClick;URL.revokeObjectURL=window.__qaRevoke;');}
 const text=await downloadedSlice14(p);assert.match(text,/- Batata \|/);
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
 await afterDebounce(p);assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('passo unitario sem efeito numerico nao grava e edicao direta permite recuperar',async p=>{
 await guest(p);await basket(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,cesta:initial.cesta.map(i=>i.g==='banana'?{...i,qtd:1e20,qtdPlena:1e20}:i)};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#catalogo');await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 for(const action of ['mais','menos']){
  await centeredClick(p,'#catalogo [data-'+action+'="banana"]');
  await p.alert(/não muda a quantidade.*Editar quantidade/);
  await afterDebounce(p);
  assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
  assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 }
 await editQuantity(p,'banana','2');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===2,5000);
 const after=await savedGuestBasket(p);
 assert.deepEqual(after.cesta,before.cesta.map(i=>i.g==='banana'?{...i,qtd:2,qtdPlena:2}:i));
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await centeredClick(p,'#catalogo [data-mais="banana"]');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===3,5000);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2);
});

scenario('limpar marcacoes visiveis respeita busca prioridade legada filtros e confirmacao sem remover produtos',async p=>{
 await pendingRouteFixture(p);const initial=await savedGuestBasket(p);
 const fixture={...initial,abreLista:true,cesta:initial.cesta.map(i=>i.g==='tomate'?{...i,pego:true,faltou:true}:i.g==='cafe'?{...i,faltou:true}:i)};
 await p.driver.executeScript('localStorage.setItem("pila.estado.visitante",arguments[0])',JSON.stringify(fixture));
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaBusca');await afterDebounce(p);
 await centeredClick(p,'#rotaSoPendentes');await p.fill('#listaBusca','TOMATE');
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 assert.equal(await (await p.element('#listaLimparMarcacoes')).isEnabled(),true);
 assert.equal(await (await p.element('#listaLimparMarcacoes')).getAttribute('aria-describedby'),'listaMarcacoesAjuda');
 await (await p.element('#listaLimparMarcacoes')).sendKeys(Key.ENTER);
 const cancelled=await p.driver.wait(until.alertIsPresent(),10000);assert.match(await cancelled.getText(),/de 1 produto/);await cancelled.dismiss();
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await centeredClick(p,'#listaLimparMarcacoes');await p.alert(/de 1 produto/);
 const one={...before,cesta:before.cesta.map(i=>i.g==='tomate'?{...i,pego:false,faltou:false}:i)};
 await p.driver.wait(async()=>!(await savedGuestBasket(p)).cesta.find(i=>i.g==='tomate').pego,5000);
 assert.deepEqual(await savedGuestBasket(p),one);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaBusca')).getAttribute('value'),'TOMATE');
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.equal(await (await p.element('#listaLimparMarcacoes')).isEnabled(),false);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await centeredClick(p,'#listaSoFaltantes');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 await p.driver.executeScript('document.getElementById("listaLimparMarcacoes").dispatchEvent(new Event("click",{bubbles:true}))');
 await afterDebounce(p);assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await centeredClick(p,'#listaLimparBusca');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata','cafe']);
 await centeredClick(p,'#listaLimparMarcacoes');await p.alert(/de 2 produto/);
 const expected={...one,cesta:one.cesta.map(i=>['batata','cafe'].includes(i.g)?{...i,pego:false,faltou:false}:i)};
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.every(i=>!i.pego&&!i.faltou),5000);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaLimparMarcacoes')).isEnabled(),false);
 await p.waitText('#mercPegos','0 de 4 itens');await p.waitText('#bTotal','R$ 0,00');
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),2);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa');
 assert.deepEqual(await savedGuestBasket(p),expected);
});

scenario('limpar marcacoes do recorte com falha conserva memoria e retry grava uma vez',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 await centeredClick(p,'#listaSoFaltantes');assert.deepEqual(await visibleRouteIds(p,'#listaToda'),['batata']);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);await failStateWrites(p);
 await centeredClick(p,'#listaLimparMarcacoes');await p.alert(/de 1 produto/);
 await p.waitText('#salvamentoAviso','Não foi possível salvar');
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await visibleRouteIds(p,'#listaToda'),[]);
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),true);
 assert.equal(await (await p.element('#listaLimparMarcacoes')).isEnabled(),false);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await p.waitText('#mercPegos','1 de 4 itens');
 await restoreStateWrites(p);await p.click('#salvarNovamente');await savedNoticeHidden(p);
 const expected={...before,cesta:before.cesta.map(i=>i.g==='batata'?{...i,pego:false,faltou:false}:i)};
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa');
 assert.deepEqual(await savedGuestBasket(p),expected);
});


async function orderedRouteIds30(p){
 return p.driver.executeScript('return [...document.querySelectorAll("#listaToda .pegar-linha")].filter(row=>!row.hidden&&!row.closest(".corredor").hidden).map(row=>row.querySelector("[data-pega]").dataset.pega)');
}
async function selectListOrder30(p,value){
 const field=await p.element('#listaOrdem');
 await p.driver.executeScript('arguments[0].scrollIntoView({block:"center",behavior:"instant"})',field);
 await p.select('#listaOrdem',value);
}
scenario('ordena lista inteira por nome dentro dos corredores preservando filtros e identidade da edicao',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p),progress=await p.text('#mercPegos'),total=await p.text('#bTotal');
 await monitorQuantityTotalWrites(p);
 assert.deepEqual(await orderedRouteIds30(p),['banana','batata','tomate','cafe']);
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('aria-controls'),'listaToda');
 await selectListOrder30(p,'nome-desc');
 assert.deepEqual(await orderedRouteIds30(p),['tomate','batata','banana','cafe'],'Cafe continua no corredor 6');
 await selectListOrder30(p,'nome');assert.deepEqual(await orderedRouteIds30(p),['banana','batata','tomate','cafe']);
 await selectListOrder30(p,'');assert.deepEqual(await orderedRouteIds30(p),['banana','batata','tomate','cafe']);
 await selectListOrder30(p,'nome-desc');await centeredClick(p,'#rotaSoPendentes');
 const route=await visibleRouteIds(p);
 await p.fill('#listaBusca',' BATATA ');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await orderedRouteIds30(p),['batata']);
 await (await p.element('#listaLimparFiltros')).sendKeys(Key.ENTER);
 assert.equal(await p.driver.executeScript('return document.activeElement.id'),'listaBusca');
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('value'),'nome-desc');
 assert.equal(await (await p.element('#listaSoFaltantes')).isSelected(),false);
 assert.equal(await (await p.element('#rotaSoPendentes')).isSelected(),true);
 assert.deepEqual(await visibleRouteIds(p),route);
 assert.deepEqual(await orderedRouteIds30(p),['tomate','batata','banana','cafe']);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.equal(await p.text('#mercPegos'),progress);assert.equal(await p.text('#bTotal'),total);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await editMarketQuantity(p,'#listaToda','banana','2,25');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===2.25,5000);
 const expected=quantityEdited(before,'banana',2.25);
 assert.deepEqual(await savedGuestBasket(p),expected);
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('value'),'nome-desc');
 assert.deepEqual(await orderedRouteIds30(p),['tomate','batata','banana','cafe']);
 assert.equal(await p.driver.executeScript('return document.activeElement.dataset.qtdMerc'),'banana');
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaOrdem');
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('value'),'');
 assert.deepEqual(await orderedRouteIds30(p),['banana','batata','tomate','cafe']);
 assert.deepEqual(await savedGuestBasket(p),expected);
});

scenario('TXT e clipboard seguem ordem por nome e conclusao antiga nao substitui novo recorte',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);await monitorQuantityTotalWrites(p);
 await selectListOrder30(p,'nome-desc');
 const names=text=>[...text.matchAll(/^- (.*?) \|/gm)].map(m=>m[1]);
 const descending=await downloadedSlice14(p);
 assert.deepEqual(names(descending),['Tomate','Batata','Banana','Café torrado']);
 assert.match(descending,/Ordem dos produtos em cada corredor: Nome \(Z–A\)\./);
 assert.ok(descending.indexOf('Corredor 1 —')<descending.indexOf('Corredor 6 —'));
 await p.driver.executeScript('window.__qaOrderCopies=[];Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:text=>new Promise((resolve,reject)=>window.__qaOrderCopies.push({text,resolve,reject}))}});');
 await centeredClick(p,'#listaCopiarTxt');
 assert.equal(await p.driver.executeScript('return window.__qaOrderCopies[0].text'),descending);
 await selectListOrder30(p,'nome');
 await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.__qaOrderCopies[0].resolve();setTimeout(()=>done(true),0)');
 assert.equal(await p.driver.executeScript('return document.getElementById("listaRecorteTexto").textContent'),'');
 await centeredClick(p,'#listaCopiarTxt');
 await p.driver.executeAsyncScript('const done=arguments[arguments.length-1];window.__qaOrderCopies[1].resolve();setTimeout(()=>done(true),0)');
 await p.waitText('#listaRecorteTexto','Recorte copiado.');
 const ascending=await p.driver.executeScript('return window.__qaOrderCopies[1].text');
 assert.deepEqual(names(ascending),['Banana','Batata','Tomate','Café torrado']);
 assert.match(ascending,/Ordem dos produtos em cada corredor: Nome \(A–Z\)\./);
 assert.equal(await downloadedSlice14(p),ascending);
 assert.deepEqual(await orderedRouteIds30(p),['banana','batata','tomate','cafe']);
 await afterDebounce(p);
 assert.deepEqual(await savedGuestBasket(p),before);assert.equal(await guestRaw(p),raw);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});


for(const kind of ['aba pendente','conteudo invalido','TXT completo'])scenario('falha no clique de download limpa recursos e recupera '+kind,async p=>{
 await guest(p);await basket(p);await afterDebounce(p);
 const original=await savedGuestBasket(p);
 let filename,button,status,message,expected,invalidRaw;
 if(kind==='aba pendente'){
  await failStateWrites(p);await centeredClick(p,'#catalogo [data-mais="banana"]');
  await p.waitText('#salvamentoAviso','Não foi possível salvar');await afterDebounce(p);
  expected={...original,cesta:incrementedBasket(original,'banana')};
  filename='pila-lista-desta-aba.json';button='#copiarListaDaAba';status='#recuperacaoTexto';
  message='Não foi possível solicitar a lista desta aba';
 }else if(kind==='conteudo invalido'){
  invalidRaw='{lista QA inválida\n';
  await corruptGuest(p,invalidRaw);await temporaryBasket(p);
  filename='pila-lista-local.json';button='#copiarListaInvalida';status='#recuperacaoTexto';
  message='Não foi possível solicitar a cópia';
 }else{
  await openCopy(p);await afterDebounce(p);
  filename='pila-lista-de-compras.txt';button='#baixarListaCompras';status='#listaComprasTexto';
  message='Não foi possível baixar a lista de compras';
 }
 const storage=()=>p.driver.executeScript('return Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]))');
 const before=await storage(),files=await readdir(p.downloadDir),session=await localSession(p);
 const displayed=kind==='TXT completo'?null:await visibleBasket(p);
 await monitorQuantityTotalWrites(p);
 await p.driver.executeScript(
  'window.__qaDownloadClick31=HTMLAnchorElement.prototype.click;window.__qaDownloadRevoke31=URL.revokeObjectURL;window.__qaDownloadFailedURLs31=[];window.__qaDownloadRevoked31=[];const filename=arguments[0];HTMLAnchorElement.prototype.click=function(){if(this.download===filename){window.__qaDownloadFailedURLs31.push(this.href);throw Error("QA inicio de download falhou")}return window.__qaDownloadClick31.call(this)};URL.revokeObjectURL=function(url){window.__qaDownloadRevoked31.push(url);return window.__qaDownloadRevoke31.call(this,url)};',filename);
 try{
  await centeredClick(p,button);await p.waitText(status,message);
  assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
  const failed=await p.driver.executeScript('return window.__qaDownloadFailedURLs31');
  assert.equal(failed.length,1);assert.match(failed[0],/^blob:/);
  assert.deepEqual(await p.driver.executeScript('return window.__qaDownloadRevoked31'),failed);
  assert.deepEqual(await readdir(p.downloadDir),files);
  assert.deepEqual(await storage(),before);
  if(displayed)assert.deepEqual(await visibleBasket(p),displayed);
  assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 }finally{
  await p.driver.executeScript('HTMLAnchorElement.prototype.click=window.__qaDownloadClick31;URL.revokeObjectURL=window.__qaDownloadRevoke31;');
 }
 if(kind==='aba pendente'){
  await downloadedDraft(p,expected);await p.waitText('#salvamentoAviso','Não foi possível salvar');
  assert.deepEqual(await savedGuestBasket(p),original);
 }else if(kind==='conteudo invalido'){
  await downloadedInvalidCopy(p,invalidRaw);await p.waitText('#salvamentoAviso','lista desta aba é temporária');
  assert.equal(await guestRaw(p),invalidRaw);
 }else{
  const file=await downloadedShoppingText(p),text=await readFile(file,'utf8');
  assert.match(text,/PILA — Lista de compras/);assert.match(text,/- Banana \|/);
  assert.match(text,/Total estimado: R\$/);
 }
 assert.equal(await p.driver.executeScript('return document.querySelectorAll("a[download]").length'),0);
 assert.deepEqual(await storage(),before);assert.equal(await localSession(p),session);
 if(displayed)assert.deepEqual(await visibleBasket(p),displayed);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
});

scenario('subtotal ordena recorte e TXT por corredor sem gravar e reaplica apos editar quantidade',async p=>{
 await pendingRouteFixture(p);await centeredClick(p,'#dobraLista summary');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).abreLista===true,5000);await afterDebounce(p);
 const before=await savedGuestBasket(p),raw=await guestRaw(p);
 const prices=await p.driver.executeScript('return Object.fromEntries(S.cesta.map(i=>[i.g,produtoDe(i).p]))');
 const ascending=['banana','batata','tomate'].sort((a,b)=>prices[a]-prices[b]).concat('cafe');
 const descending=['banana','batata','tomate'].sort((a,b)=>prices[b]-prices[a]).concat('cafe');
 await monitorQuantityTotalWrites(p);
 await selectListOrder30(p,'subtotal');assert.deepEqual(await orderedRouteIds30(p),ascending);
 await selectListOrder30(p,'subtotal-desc');assert.deepEqual(await orderedRouteIds30(p),descending);
 const text=await downloadedSlice14(p);
 const names={banana:'Banana',batata:'Batata',tomate:'Tomate',cafe:'Café torrado'};
 assert.deepEqual([...text.matchAll(/^- (.*?) \|/gm)].map(m=>m[1]),descending.map(id=>names[id]));
 assert.match(text,/Ordem dos produtos em cada corredor: Maior subtotal\./);
 await p.fill('#listaBusca','BATATA');await centeredClick(p,'#listaSoFaltantes');
 assert.deepEqual(await orderedRouteIds30(p),['batata']);
 await centeredClick(p,'#listaLimparFiltros');assert.deepEqual(await orderedRouteIds30(p),descending);
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('value'),'subtotal-desc');
 await afterDebounce(p);assert.equal(await guestRaw(p),raw);assert.deepEqual(await savedGuestBasket(p),before);
 assert.deepEqual(await p.driver.executeScript('return window.__qaTotalWrites'),[]);
 await editMarketQuantity(p,'#listaToda','banana','100');
 await p.driver.wait(async()=>(await savedGuestBasket(p)).cesta.find(i=>i.g==='banana').qtd===100,5000);
 const after=await savedGuestBasket(p);assert.deepEqual(after,quantityEdited(before,'banana',100));
 assert.equal((await orderedRouteIds30(p))[0],'banana');
 assert.equal(await p.driver.executeScript('return window.__qaTotalWrites.length'),1);
 await p.driver.navigate().refresh();await p.element('#v-rota.ativa #listaOrdem');
 assert.equal(await (await p.element('#listaOrdem')).getAttribute('value'),'');
 assert.deepEqual(await savedGuestBasket(p),after);
});
