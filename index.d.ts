/*!
 * Sigwork - Type Definitions
 * Copyright (c) 2026-present Murillo Brandão
 * MIT License
 */

// ─── Core Types ──────────────────────────────────────────────────────────────

/** A function that stops/disposes a reactive effect. */
export type StopFn = () => void;

/** A readable and writable reactive signal. */
export interface Signal<T> {
   get value(): T;
   set value(v: T);
}

/** A read-only derived signal (from `computed`). */
export interface ReadonlySignal<T> {
   readonly value: T;
}

// ─── Signals ─────────────────────────────────────────────────────────────────

/** Creates a reactive signal with an initial value. */
export function signal<T>(value: T): Signal<T>;
export function signal<T = undefined>(): Signal<T | undefined>;

/** Creates a derived read-only signal from a computation. */
export function computed<T>(fn: () => T): ReadonlySignal<T>;

/** Creates a deep reactive proxy for an object. */
export function reactive<T extends object>(obj: T): T;

// ─── Effects ─────────────────────────────────────────────────────────────────

/** Runs `fn` reactively, re-executing whenever its dependencies change. Returns a stop function. */
export function effect(fn: () => void | StopFn, is_scope?: boolean): StopFn;

/** Like `effect`, but creates an owned scope that tracks child effects for cleanup. */
export function scope(fn: () => void | StopFn): StopFn;

/** Runs `fn` without tracking any signal reads as dependencies. */
export function untrack<T>(fn: () => T): T;

/**
 * Watches a signal or getter and calls `cb` when the value changes.
 * Does NOT call `cb` on the initial run.
 */
export function watch<T>(
   source: Signal<T> | (() => T),
   cb: (newValue: T, oldValue: T) => void
): StopFn;

// ─── Lifecycle ───────────────────────────────────────────────────────────────

/** Registers a callback to run after the component is mounted to the DOM. */
export function onMount(fn: () => void): void;

/** Registers a callback to run before the component is removed from the DOM. */
export function onUnmount(fn: () => void): void;

// ─── Context / Dependency Injection ─────────────────────────────────────────

/** Provides a value in the current component's context tree. */
export function provide<T = any>(key: string | symbol, value: T): void;

/** Injects a value from an ancestor component's context. */
export function inject<T = any>(key: string | symbol, defaultValue?: T): T | undefined;

// ─── Renderer ────────────────────────────────────────────────────────────────

/** Context passed as the second argument to component functions. */
export interface ComponentContext {
   /** The child nodes/values passed to the component. */
   children: any[];
   /** Emits a custom event to the parent via `onEventName` props. */
   emit: (event: string, ...args: any[]) => void;
}

type Child = Node | string | number | boolean | null | (() => Child | Child[]) | Child[];

/** Creates a DOM element from a tag name. */
export function h(tag: string, props: Record<string, any> | null, ...children: Child[]): Element;
/** Creates and renders a component function. */
export function h<P extends Record<string, any>>(
   tag: (props: P, ctx: ComponentContext) => Node | (() => Node) | null,
   props: P | null,
   ...children: Child[]
): Node;

// ─── Control Flow ────────────────────────────────────────────────────────────

/** Conditionally renders content. Returns a reactive getter. */
export function If(
   cond: () => boolean,
   renderFn: () => Child,
   fallback?: (() => Child) | null
): () => Child;

/** Renders a list reactively with keyed diffing. Returns a reactive getter. */
export function For<T>(
   list: T[] | Signal<T[]> | (() => T[]),
   key: string | ((item: T, index: number) => any) | null,
   renderFn: (item: T, index: number) => Node
): () => Node[];

// ─── Built-in Components ─────────────────────────────────────────────────────

/** Dynamically renders a component or tag determined by the `is` prop. */
export function Component(
   props: { is: string | (() => string) | ((props: any, ctx: ComponentContext) => any); [key: string]: any },
   ctx: ComponentContext
): () => Element;

/** Wraps a child with CSS class-based enter/leave transitions. */
export function Transition(
   props: {
      /** [active-class, from-class, to-class] for enter transition */
      enter?: [string, string, string];
      /** Class applied while element is idle/visible */
      idle?: string;
      /** [active-class, from-class, to-class] for leave transition */
      leave?: [string, string, string];
   },
   ctx: { children: [Child] }
): Node | null | (() => Node | null);

// ─── App Mount ───────────────────────────────────────────────────────────────

/**
 * Mounts a root component into a DOM target.
 * @returns A function that unmounts and cleans up the app.
 */
declare function sigwork(
   target: Element,
   root: (props: any, ctx: ComponentContext) => Node | (() => Node),
   props?: Record<string, any>
): StopFn;

export default sigwork;

// ─── JSX Support ─────────────────────────────────────────────────────────────
// To use JSX with Sigwork, add to your tsconfig/jsconfig:
//   "jsx": "react", "jsxFactory": "h", "jsxFragmentFactory": "null"

export namespace JSX {
   type Element = globalThis.Element;
   interface ElementClass {
      (props: any, ctx: ComponentContext): Element | (() => Element) | null;
   }
   interface IntrinsicElements {
      [tag: string]: Record<string, any>;
   }
}
