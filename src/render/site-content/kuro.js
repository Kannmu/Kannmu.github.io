import { portrait } from '../../../public/js/kuro/presence.mjs';

// One portrait per page, in the host's own layout.
export default function presence(place, zh) {
  const mode=place==='reader'?' kr-dock':['home','about','error'].includes(place)?'':' kr-guide';
  const help=place==='help';
  const slot=`<div class="kr-presence kr-${place}${mode}">${portrait(place,zh)}</div>`;
  return `${help?`<template data-kuro-help>${slot}</template>`:slot}
    <script type="module" data-cfasync="false" src="/js/kuro/${help?'help':'intro'}.mjs"></script>`;
}
