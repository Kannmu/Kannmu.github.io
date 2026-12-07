// Compatibility for direct imports of Strata's original unbundled module.
import { navigation as sharedNavigation } from '../shared/navigation.js';

export function navigation(canvas, stick, { jump, crouch, sprint }, actions) {
  return sharedNavigation(canvas, stick, { jump, crouch, sprint }, actions, { capturePointerEnd: true });
}
