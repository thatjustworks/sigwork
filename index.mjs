/*
*  Sigwork - [Sig]nal-based Frontend Frame[work]
*  Copyright (c) 2026 Murillo Brandão <@murillobrand>
*/

// Helpers
const isFn = (v) => typeof v === 'function';
const isNode = (v) => v instanceof Node;


/*
*  Signals System - A minimal reactive system for fine-grained updates.
*/

/*----- Schedule System -----*/
let isScheduled = false;
const queue = new Set();
const tick = () => {
   while( queue.size ){
      const runs = [...queue];
      queue.clear();
      runs.forEach(fn => fn());
   }
   isScheduled = false;
}

/*----- Effects -----*/
let activeEffect = null;
export const effect = (fn, is_scope = false) => {
   let cleanup = null;
   const run = () => {
      stop();
      const prev = activeEffect;
      activeEffect = run;
      cleanup = fn();
      activeEffect = prev;
   }
   const stop = () => {
      run.e.forEach(subs => subs.delete(run));
      run.e.clear();
      isFn(cleanup) && cleanup();
      run.c?.forEach(f => f());
   }
   run.e = new Set();
   is_scope && (run.c = []);
   run();
   activeEffect?.c?.push(stop);
   return stop;
}
export const scope = f => effect(f, true);

const track = (subs) => {
   if( activeEffect && !activeEffect.c ){
      subs.add(activeEffect);
      activeEffect.e.add(subs);
   }
}

/*----- Signals -----*/
export const signal = (value) => {
   const subs = new Set();
   return {
      get value(){
         track(subs);
         return value;
      },
      set value(newValue){
         if( newValue === value ) return;
         value = newValue;
         subs.forEach(fn => queue.add(fn));
         if( !isScheduled ) queueMicrotask(tick);
         isScheduled = true;
      }
   }
}

export const untrack = (fn) => {
   const prev = activeEffect;
   activeEffect = null;
   const result = fn();
   activeEffect = prev;
   return result;
}

export const computed = (fn) => {
   const sig = signal();
   effect(() => sig.value = fn());
   return { get value(){ return sig.value; } };
}

const reactiveCache = new WeakMap();
export const reactive = (obj) => {
   if( reactiveCache.has(obj) ){
      return reactiveCache.get(obj);
   }
   
   const subs = {};
   const proxy = new Proxy(obj, {
      get(t, key){
         track(subs[key] ??= new Set());
         const val = t[key];
         return (val && typeof val === 'object') ? reactive(val) : val;
      },
      set(t, key, val){
         if( t[key] === val ) return true;
         t[key] = val;
         if(subs[key]){ 
            subs[key].forEach(fn => queue.add(fn)); 
            if( !isScheduled ) queueMicrotask(tick);
            isScheduled = true;
         }
         return true;
      }
   });
   reactiveCache.set(obj, proxy);
   return proxy;
}

export const watch = (source, cb) => {
   let first = true, oldValue;
   return effect(() => {
      const newValue = isFn(source) ? source() : source.value;
      if( !first ) untrack(() => cb(newValue, oldValue));
      else first = false;
      oldValue = newValue;
   });
}



/*
*  Rendering System - A JSX-inspired renderer with support for components, conditionals, lists, and transitions.
*/

// Component management
let context = null;
export const onMount = (fn) => context?.m.push(fn);
export const onUnmount = (fn) => context?.u.push(fn);
export const provide = (key, value) => context && (context.p[key] = value);
export const inject = (key, dft) => context && (key in context.p ? context.p[key] : dft);

// Rendering
export const h = (tag, props, ...children) => {
   props = props || {};
   children = children.flat(Infinity);

   // Component handling
   if( isFn(tag) ){
      const prev = context;
      context = { m: [], u: [], p: { ...(prev?.p || {}) } };
      let el;
      const stop = effect(() => { 
         el = tag(props, { 
            children,
            emit: (evt, ...args) => 
               props[`on${evt[0].toUpperCase()}${evt.slice(1)}`]?.(...args),
         });
         return () => el.$c.u.forEach(fn => fn());
      }, true);
      if( isNode(el) || isFn(el) ){ 
         el.$c = context;
         el.$s = stop;
      }
      context = prev;
      return el;
   }

   // Handle fragments (null tag)
   if(!tag) return () => children;

   // Normal element handling
   let el = document.createElement(tag), is_svg;
   if( el instanceof HTMLUnknownElement ){ // svg
      is_svg = el = document.createElementNS("http://www.w3.org/2000/svg", tag);
   }

   for(const key in props){
      if( key.startsWith('on') ) 
         el.addEventListener(key.slice(2).toLowerCase(), props[key]);
      else if( key === "ref" )
         isFn(props[key]) ? props[key](el) : props[key].value = el;
      else if( isFn(props[key]) )
         effect(() => ((key in el && !is_svg) ? el[key] = props[key]() : el.setAttribute(key, props[key]())));
      else (key in el && !is_svg) ? el[key] = props[key] : el.setAttribute(key, props[key]);
   }

   children.forEach(child => append(el, child));

   return el;
}

   const append = (parent, child) => {
      if( child === null ) return;
      if( isFn(child) ){
         const anchor = document.createTextNode('');
         parent.appendChild(anchor);
         let nodes = [];
         effect(() => {
            effect(() => {
               const newNodes = [child()].flat(Infinity)
                  .map(node => isFn(node) ? node() : node)
                  .flat(Infinity)
                  .filter(node => node !== null)
                  .map(node => isNode(node) ? node : document.createTextNode(String(node)));
               const oldNodes = nodes.filter(node => {
                  const keep = newNodes.includes(node);
                  if(!keep) remove(node); // remove
                  return keep;
               });
               const oldIdxs = new Map( oldNodes.map((node, i) => [node, i]) );
               for(let i = newNodes.length - 1, p = oldNodes.length - 1; i >= 0; i--){
                  const node = newNodes[i];
                  const ref = newNodes[i+1] || anchor;
                  if( !oldIdxs.has(node) ){ // insert
                     anchor.parentNode.insertBefore(node, ref);
                     node.$c?.m.forEach(fn => fn());
                  }
                  else if( oldNodes[p] !== node ){ // move
                     if( newNodes[i-1] !== oldNodes[p] ){ // swap
                        anchor.parentNode.insertBefore(oldNodes[p], node);
                        oldNodes[oldIdxs.get(node)] = oldNodes[p];
                        oldNodes[p] = node;
                        p--;
                     }
                     anchor.parentNode.insertBefore(node, ref);
                  }
                  else p--;
               }
               nodes = newNodes;
            });
         }, true);
      }
      else if( isNode(child) ) parent.appendChild(child);
      else parent.appendChild( document.createTextNode(String(child)) );
   }

   const remove = (node) => {
      node.$s?.();
      node.$l?.(() => node.remove());
      if( !node.$l ) node.remove();
   }

const render = (fn, ...data) => {
   let node;
   const stop = effect(() => {
      node = fn(...data);
      if( isFn(node) ) node = node();
   }, true);
   node && (node.$s = stop);
   return node;
}

/*----- Helper functions -----*/
export const If = (cond, renderFn, fallback = null) => {
   let cached, current;
   return () => {
      const show = cond();
      if( show !== current ){
         cached = show ? render(renderFn) : (isFn(fallback) ? render(fallback) : fallback);
      }
      current = show;
      return cached;
   }
}

export const For = (list, key, renderFn) => {
   let cache = new Map();
   return () => {
      const next = new Map();
      const nodes = (isFn(list) ? list() : list.value || list).map((item, index) => {
         const idx = isFn(key) ? key(item, index) : key ? item[key] : item;
         let node = cache.get(idx);
         if( !node ){
            node = render(renderFn, item, index);
         }
         next.set(idx, node);
         return node;
      });
      cache = next;
      return nodes;
   }
}

/*----- Built-in Components -----*/
export const Component = ({ is, ...props }, { children }) => () => h(
   isFn(is) ? is() : is, props, children
);

export const Transition = ({ enter: e, idle, leave: l }, { children: [c] }) => {
   const decorate = (el) => {
      if( !isNode(el) ) return el;

      const addClass = c => c && el.classList.add(...c.split(' '));
      const removeClass = c => c && el.classList.remove(...c.split(' '));

      if( e ){
         requestAnimationFrame(() => {
            addClass(e[1]);
            requestAnimationFrame(() => {
               addClass(e[0]);
               removeClass(e[1]);
               addClass(e[2]);
               el.addEventListener('transitionend', () => {
                  removeClass(e[2]);
                  removeClass(e[0]);
                  addClass(idle);
               }, { once: true });
            });
         })
      }

      if( l ){
         el.$l = (done) => {
            removeClass(idle);
            addClass(l[1]);
            requestAnimationFrame(() => {
               addClass(l[0]);
               removeClass(l[1]);
               addClass(l[2]);
               el.addEventListener('transitionend', () => {
                  removeClass(l[2]);
                  removeClass(l[0]);
                  done();
               }, { once: true });
            });
         }
      }

      return el;
   }

   if( !c ) return null;
   if( isFn(c) ){
      return () => decorate(c());
   }
   return decorate(c);
}


/*
*  App creation - The main entry point that mounts a component to the DOM and handles lifecycle.
*/
export default (target, root, props) => {
   const el = h(root, props);
   target.appendChild(el);
   el.$c.m.forEach(fn => fn()); // Run onMount hooks
   return () => remove(el);
}