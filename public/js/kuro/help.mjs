// A closed guide (including no-JS use) needs only its original instructions.
const template=document.querySelector('template[data-kuro-help]');
const details=template?.closest('details');
function activate() {
  if(!details?.open) return;
  details.removeEventListener('toggle',activate);
  template.replaceWith(template.content);
  import('./intro.mjs').catch(()=>{});
}
details?.addEventListener('toggle',activate);
activate();
