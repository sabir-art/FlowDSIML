import { enhancePassword, type PasswordHandle, type PasswordOptions } from './password';

/**
 * `PasswordInput` pour React (app) et Preact (lecteur) : la même fabrique, branchée sur les fonctions de
 * chaque bibliothèque. Le composant rend le cadre `.fd-pw`, le champ et le bouton `.fd-pw__eye` ; toute
 * la logique de l'œil est dans le cœur `enhancePassword` (password.ts).
 *  - `actions` : boutons en plus dans le champ (Copier, pour l'accès protégé) ;
 *  - `allowValue` : exception de l'accès protégé, la valeur générée par TutoClick peut être montrée.
 */
export interface PasswordInputExtra extends PasswordOptions {
  className?: string;
  actions?: unknown;
  allowValue?: string | null;
}

interface Lib {
  createElement: (type: string, props: Record<string, unknown> | null, ...kids: unknown[]) => unknown;
  useRef: <T>(v: T) => { current: T };
  useLayoutEffect: (fn: () => void | (() => void), deps?: unknown[]) => void;
}

export function makePasswordInput(R: Lib) {
  return function PasswordInput(props: PasswordInputExtra & Record<string, unknown>) {
    const { noEye, guard, secret, lang, className, actions, allowValue, ref: outer, ...input } = props;
    const el = R.useRef<HTMLInputElement | null>(null);
    const h = R.useRef<PasswordHandle | null>(null);
    R.useLayoutEffect(() => {
      h.current = enhancePassword(el.current!, { noEye, guard, secret, lang });
      return () => h.current?.destroy();
    }, []);
    // Valeur générée par TutoClick (accès protégé) : avant la détection des valeurs posées par le code
    R.useLayoutEffect(() => {
      if (allowValue && el.current?.value === allowValue) h.current?.allow(allowValue);
    }, [allowValue]);
    R.useLayoutEffect(() => {
      h.current?.update({ noEye, secret, lang });
      h.current?.sync();
    });
    const setRef = (n: HTMLInputElement | null) => {
      el.current = n;
      if (typeof outer === 'function') outer(n);
      else if (outer && typeof outer === 'object') (outer as { current: unknown }).current = n;
    };
    return R.createElement(
      'span',
      { className: `fd-pw${className ? ` ${className}` : ''}`, 'data-align-zone': '' },
      R.createElement('input', { ...input, ref: setRef, type: 'password', className: 'fd-pw__input' }),
      R.createElement('button', { type: 'button', className: 'fd-pw__eye', hidden: true }),
      actions ? R.createElement('span', { className: 'fd-pw__acts' }, actions) : null,
    );
  };
}
