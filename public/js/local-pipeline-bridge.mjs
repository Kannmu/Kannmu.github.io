import { receiveBatch } from '../tools/shared/local-pipeline.mjs';

// The Vue application mounts in the preceding module. Use its photo picker,
// never the separate background-image control.
void receiveBatch('pholo', files => {
  const input = document.querySelector('#pholo-workspace #app input[type=file][multiple]');
  if (!input || input.disabled) throw Error('Picker unavailable');
  const data = new DataTransfer();
  for (const file of files) data.items.add(file);
  input.files = data.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}, message => {
  const alert = document.createElement('p');
  alert.role = 'alert';
  alert.textContent = message;
  document.querySelector('#pholo-workspace').prepend(alert);
});
