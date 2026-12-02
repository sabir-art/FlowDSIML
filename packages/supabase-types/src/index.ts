/**
 * Types de la base Supabase.
 * database.ts est GÉNÉRÉ : `pnpm db:types` (ne pas éditer à la main).
 */
export type { Json } from './database';
import type { Database as Generated } from './database';

/*
 * Le générateur type les arguments des fonctions SQL sans `null`, alors que PostgreSQL accepte `null` pour
 * tout argument (« pas de filtre », « jamais », « aucun dossier »). Passer `undefined` à la place changerait
 * le sens : l'argument serait omis et sa valeur par défaut s'appliquerait (90 jours pour une clé d'API,
 * par exemple). On rend donc chaque argument nullable ici, sans retoucher le fichier généré.
 */
type NullableArgs<A> = A extends Record<string, unknown> ? { [K in keyof A]: A[K] | null } : A;
type PatchFunction<D> = D extends { Args: infer A }
  ? { [P in keyof D]: P extends 'Args' ? NullableArgs<A> : D[P] }
  : D;
/*
 * Colonnes obligatoires remplies par un trigger « before insert » à partir d'une autre colonne : le client
 * n'a pas à les fournir (step_comments_context, demo_pages_context).
 */
type FilledByTrigger = { step_comments: 'demo_id' | 'workspace_id'; demo_pages: 'workspace_id' };
type Optional<I, C> = { [X in keyof I as X extends C ? never : X]: I[X] } & {
  [X in keyof I as X extends C ? X : never]?: I[X];
};
type Flat<T> = { [K in keyof T]: T[K] };
type PatchTable<D, C> = { [P in keyof D]: P extends 'Insert' ? Flat<Optional<D[P], C>> : D[P] };
type PatchTables<T> = {
  [N in keyof T]: N extends keyof FilledByTrigger ? PatchTable<T[N], FilledByTrigger[N]> : T[N];
};
type PatchSchema<S> = {
  [K in keyof S]: K extends 'Functions'
    ? { [N in keyof S[K]]: PatchFunction<S[K][N]> }
    : K extends 'Tables'
      ? PatchTables<S[K]>
      : S[K];
};
export type Database = {
  [S in keyof Generated]: S extends 'public' ? PatchSchema<Generated[S]> : Generated[S];
};

type PublicSchema = Database['public'];
export type Tables<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Row'];
export type TablesInsert<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Insert'];
export type TablesUpdate<T extends keyof PublicSchema['Tables']> = PublicSchema['Tables'][T]['Update'];
export type Enums<T extends keyof PublicSchema['Enums']> = PublicSchema['Enums'][T];

export type WorkspaceRole = Enums<'workspace_role'>;
export type DemoStatus = Enums<'demo_status'>;
