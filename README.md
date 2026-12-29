# html-parser.ts
[![npm Package Version](https://img.shields.io/npm/v/html-parser.ts.svg?maxAge=2592000)](https://www.npmjs.com/package/html-parser.ts)

The zero-dependency robust and fast html parser for node.js and browser that return the dom (tree) structure.

## Why html-parser.ts
I tried to find a html parser for node.js.

I found many complicated libraries that were matching my need.

And I found some simple libraries that were too low level, requiring user to handle open and close of element.
(That looks like tokenizer (higher level though) than a parser.)

## Benchmark

Median parse time (ms, IQR = Q3 − Q1) and memory on 4 real pages; 31 fresh-process runs per cell (3 warm-up processes discarded, shuffled), Node v24.22.1, Linux x86_64. Measured on commit `4117305`.

| Page (size) | html-parser.ts | htmlparser2 12 | linkedom 0.18 | parse5 8.1 |
|---|---:|---:|---:|---:|
| MDN (183 KB) | **7.039 ms (0.873)** | 11.009 ms (1.179) | 15.857 ms (1.804) | 20.153 ms (2.174) |
| BBC (364 KB) | **7.726 ms (1.278)** | 9.479 ms (3.420) | 13.180 ms (0.482) | 21.834 ms (1.430) |
| Verge (986 KB) | **11.576 ms (0.843)** | 19.296 ms (1.030) | 29.903 ms (2.155) | 38.888 ms (1.528) |
| Wikipedia (793 KB) | **19.321 ms (1.762)** | 27.527 ms (1.614) | 51.670 ms (2.364) | 43.218 ms (2.638) |

Memory cells: RSS delta after GC / maxRSS.

| Page | html-parser.ts | htmlparser2 12 | linkedom 0.18 | parse5 8.1 |
|---|---:|---:|---:|---:|
| MDN | +10.8 / 64.5 MB | **+2.9 / 66.9 MB** | +4.8 / 82.6 MB | +15.9 / 73.2 MB |
| BBC | +11.9 / 66.6 MB | **+2.1 / 66.9 MB** | +3.0 / 81.8 MB | +14.0 / 71.1 MB |
| Verge | +16.8 / 73.3 MB | **+6.0 / 71.9 MB** | +9.7 / 89.9 MB | +20.8 / 79.1 MB |
| Wikipedia | +22.9 / 78.7 MB | **+9.9 / 75.6 MB** | +22.9 / 103.3 MB | +27.0 / 84.8 MB |

- html-parser.ts runs fastest in the benchmark, but uses more memory than htmlparser2 (compare RSS delta; maxRSS is close).
- `<noscript>` handling differs from parse5: its content is parsed as elements here, while parse5 treats it as raw text.

## Typescript Signature (Named Exported Library)

Details refer to [core.ts](./src/core.ts) on Github repo or `html-parser.ts/dist/core.d.ts` on npm package.

### Main Functions
```typescript
function parseHtmlDocument (html: string, skipTrim?: boolean): Document;
function parseFile     (filename: string, skipTrim?: boolean): Promise<Document>;

type WalkResult = unknown | 'skip_child';
function walkNode         (node: Node, f: (node: Node, parent: Node, idx: number) => void, parent?: Node, idx?: number): WalkResult;
function walkNodeReversed (node: Node, f: (node: Node, parent: Node, idx: number) => void, parent?: Node): void;

function isTagName    (node: Node, tagName : string  ): boolean;
function isAnyTagName (node: Node, tagNames: string[]): boolean;

/** including the given node */
function getElementByTagName    (node: Node, tagName: string): HTMLElement | undefined;
/** including the given node */
function getElementsByTagName   (node: Node, tagName: string): HTMLElement[];
/** including the given node */
function hasElementByTagName    (node: Node, tagName: string): boolean;
/** including the given node */
function hasElementByAnyTagName (node: Node, tagNames: string[]): boolean;
```

### Main Classes
```typescript
abstract class Node {
    abstract outerHTML: string;
    abstract minifiedOuterHTML: string;
    abstract textContent: string | null;
    childNodes?: Node[];
    forEachChildNode(f: (node: Node, idx: number, childNodes: Node[]) => void): void;
    abstract clone(): this;
    static cloneChildNodes(node: Node): Node[] | undefined;
}
class Text extends Node {}
interface Attr {
    name: string;
    extraAfterName?: string;
    extraBeforeValue?: string;
    value?: string;
}
class Attributes extends Node {
    attrs: Array<Attr | string>;
    textContent: null;
    forEachAttr(f: (attr: Attr) => void): void;
    toObject(): Record<string, string>
    hasName(name: string): boolean;
    getValue(name: string): string | undefined;
}
class HTMLElement extends Node {
    tagName: string;
    parentElement?: HTMLElement;
    noBody?: boolean;
    attributes?: Attributes;
    notClosed: boolean;
    extraClosing?: boolean;
    textContent: string;
    innerHTML: string;
    /** @param tagName assume to be in lower case */
    isTagName(tagName: string): boolean;
    /** @param tagNames assume to be in lower case */
    isAnyTagName(tagNames: string[]): boolean;
    hasText(): boolean;
    /** not including this element */
    getElementsByTagName(tagName: string): HTMLElement[];
    /** not including this element */
    hasElementByTagName(tagName: string): boolean;
    /** not including this element */
    hasElementByAnyTagName(tagNames: string[]): boolean;
}
class Command extends HTMLElement {}
class Comment extends Command {
    tagName: string;
    content: string;
}
abstract class DSLElement extends HTMLElement {
    textContent: string;
    abstract minifiedTextContent: string;
}
class Style extends DSLElement {}
class Script extends DSLElement {}
class Document extends Node {
    childNodes: Node[];
}
// for easy reference
let NodeClasses = [
  Text,
  Attributes,
  HTMLElement,
  Command,
  Comment,
  DSLElement,
  Style,
  Script,
  Document,
];
```

## Core Progress

Parse and encode html document / fragment:

- [x] text
- [x] normal element
- [x] command
- [x] short-closed elements
- [x] comment
- [x] implicitly close optional end tags*, e.g. li, td
- [x] auto fix not properly closed elements*
- [x] style
- [x] script
  - [x] regex
- [x] svg
- [x] extra string quote in attr*

Auto recover from extra string quote in attr*: e.g. `<li class=" my-class"">`

### Auto close elements

#### Optional end tags
`li`, `dt`, `dd`, `td`, `th`, `tr`, `p`, `option`, `optgroup`, `thead`, `tbody`, `caption`, `colgroup`, `rt` and `rp` are implicitly closed when the next start tag begins a sibling.

For example, this input:

```html
<ul>
  <li>one
  <li>two
</ul>
```

is parsed as two sibling `li` elements, the same as:

```html
<ul>
  <li>one</li>
  <li>two</li>
</ul>
```

Another example, `<p>one<p>two` is parsed as two sibling `p` elements:

```html
<p>one</p>
<p>two</p>
```

#### Unexpected closing tag
```
when unexpected closing tag is saw

  if the tag name is in an ancestor (i.e. the parent or any outer element)
    auto close until the matching ancestor

  otherwise
    keep the unexpected closing tag as an empty extraClosing node
    (kept in outerHTML by default, omitted when config.autoRepair = true)
```

For example, `<p>text<b>bold</p>more` closes the open `b` until the ancestor `p` matches:

- with `config.autoRepair = true`: `<p>text<b>bold</b></p>more`
- with `config.autoRepair = false` (default): `<p>text<b>bold</p>more` (kept as-is, `b` is marked not closed)

Another example, `<p>a</b>b` has no open `b` to close, so `</b>` becomes an empty `extraClosing` node:

- with `config.autoRepair = true`: `<p>a</p>b`
- with `config.autoRepair = false` (default): `<p>a</b>b` (kept as-is)

## Future work
To implement more query selector if needed.

## License

This project is licensed with [BSD-2-Clause](./LICENSE)

This is free, libre, and open-source software. It comes down to four essential freedoms [[ref]](https://seirdy.one/2021/01/27/whatsapp-and-the-domestication-of-users.html#fnref:2):

- The freedom to run the program as you wish, for any purpose
- The freedom to study how the program works, and change it so it does your computing as you wish
- The freedom to redistribute copies so you can help others
- The freedom to distribute copies of your modified versions to others
