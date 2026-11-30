import { createElement, type ComponentChildren, type JSX } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { makePasswordInput, type PasswordInputExtra } from './passwordInput';

export type PasswordInputProps = Omit<JSX.InputHTMLAttributes<HTMLInputElement>, 'type' | 'ref' | 'lang'> &
  Omit<PasswordInputExtra, 'actions'> & {
    actions?: ComponentChildren;
    inputRef?: { current: HTMLInputElement | null };
  };

/** Champ de mot de passe commun, version Preact (lecteur). `inputRef` : le champ (Preact ne passe pas `ref`). */
const Base = makePasswordInput({ createElement: createElement as never, useRef, useLayoutEffect });
export function PasswordInput({ inputRef, ...p }: PasswordInputProps) {
  return Base({ ...(p as Record<string, unknown>), ref: inputRef }) as JSX.Element;
}
