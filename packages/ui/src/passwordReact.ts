import {
  createElement,
  useLayoutEffect,
  useRef,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import { makePasswordInput, type PasswordInputExtra } from './passwordInput';

export type PasswordInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'lang'> &
  Omit<PasswordInputExtra, 'actions'> & { actions?: ReactNode; ref?: Ref<HTMLInputElement> };

/** Champ de mot de passe commun, version React (app). */
export const PasswordInput = makePasswordInput({
  createElement: createElement as never,
  useRef,
  useLayoutEffect,
}) as unknown as (p: PasswordInputProps) => ReactNode;
