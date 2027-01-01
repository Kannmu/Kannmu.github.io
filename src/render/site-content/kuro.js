import { portrait } from '../../../public/js/kuro/presence.mjs';

// One portrait per page, in the host's own layout.
export default function presence(place, zh) {
  const mode=place==='reader'?' kr-dock':['home','about','error'].includes(place)?'':' kr-guide';
  return `<div class="kr-presence kr-${place}${mode}">
    ${portrait(place,zh)}
    <script type="module" data-cfasync="false" src="/js/kuro/intro.mjs"></script>
  </div>`;
}
