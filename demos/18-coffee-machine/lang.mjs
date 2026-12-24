// @ts-check
// English unless the address asks for Russian. In Node there is no address, so the CLI is English.
export const russian=new URLSearchParams(globalThis.location?.search).get('lang')==='ru';
/** @param {string} en @param {string} ru */
export const say=(en,ru)=>russian?ru:en;

/** Swap the words written in the page, including those inside templates. @param {ParentNode} root */
function translate(root){
  for(const node of root.querySelectorAll('[data-ru]'))node.textContent=node.getAttribute('data-ru');
  for(const name of ['title','aria-label']){
    for(const node of root.querySelectorAll('[data-ru-'+name+']'))node.setAttribute(name,node.getAttribute('data-ru-'+name)??'');
  }
  for(const node of root.querySelectorAll('[data-href-ru]'))node.setAttribute('href',node.getAttribute('data-href-ru')??'');
  for(const template of root.querySelectorAll('template'))translate(template.content);
}
// Runs on import, before the page scripts copy the templates.
if(globalThis.document){
  if(russian){
    document.documentElement.lang='ru';
    translate(document);
  }
  // Keep the rest of the address, such as ?case=11, when the language changes.
  const other=new URLSearchParams(location.search);
  other.set('lang',russian?'en':'ru');
  document.getElementById('language')?.setAttribute('href','?'+other);
}
