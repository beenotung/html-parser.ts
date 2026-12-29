export let config = {
  dev: false,
  debug: false,
  debugStream: false,
  autoRepair: false,
};
// config.dev = true;
// config.debug = true;
// config.autoRepair = true;

export interface Cursor {
  html: string;
  i: number;
}

export abstract class Node {
  abstract outerHTML: string;
  abstract minifiedOuterHTML: string;
  abstract textContent: string | null;
  childNodes?: Node[];

  forEachChildNode (f: (node: Node, idx: number, childNodes: Node[]) => void) {
    if (this.childNodes) {
      this.childNodes.forEach(f);
    }
  }

  abstract clone (): this;

  static cloneChildNodes (node: Node): Node[] | undefined {
    return node.childNodes
      ? node.childNodes.map((node) => node.clone())
      : node.childNodes;
  }
}

export interface NodeConstructor<T extends Node> {
  name: string;

  new (): T;

  parse (cursor: Cursor): T;
}

// @ts-expect-error
const dev = console.log.bind(console, '[parser]');

export type WalkResult = void | 'skip_child' | Promise<void | 'skip_child'>;

export function walkNode (
  node: Node,
  f: (node: Node, parent: Node, idx: number) => WalkResult,
  parent = node,
  idx = -1,
) {
  const res = f(node, parent, idx);
  if (res !== 'skip_child' && node.childNodes) {
    node.childNodes.forEach((child, idx) => walkNode(child, f, node, idx));
  }
}

export function walkNodeReversed (
  node: Node,
  f: (node: Node, parent: Node, idx: number) => void,
  parent = node,
) {
  const stack: Array<{ node: Node; parent: Node; idx: number }> = [];
  walkNode(
    node,
    (node, parent, idx) => {
      stack.push({ node, parent, idx });
    },
    parent,
  );
  for (let i = stack.length; i > 0; i--) {
    const { node, parent, idx } = stack.pop()!;
    f(node, parent, idx);
  }
}

/**
 * trim the left and right whitespace, but preserve at most one whitespace if it exist
 * */
export function trimText (s: string): string {
  let t = s.trimLeft();
  if (t.length !== s.length) {
    t = s[0] + s.substr(1).trimLeft();
  }
  s = t;
  t = s.trimRight();
  if (t.length !== s.length) {
    t = s.substr(0, s.length - 1).trimRight() + s[s.length - 1];
  }
  return t;
}

function assert (b: boolean, error) {
  if (!b) {
    if (typeof error === 'string') {
      throw new Error(error);
    }
    throw error;
  }
}

function newObject<T> (o: T): T {
  return new (o as any).constructor();
}

export class Text extends Node {
  outerHTML: string;

  clone (): this {
    const node = newObject(this);
    node.outerHTML = this.outerHTML;
    node.childNodes = Node.cloneChildNodes(this);
    return node;
  }

  get minifiedOuterHTML (): string {
    return trimText(this.outerHTML);
  }

  get textContent (): string {
    return this.outerHTML;
  }

  static parse (cursor: Cursor): Text {
    const html = cursor.html;
    const end = html.indexOf('<', cursor.i);
    const stop = end === -1 ? html.length : end;
    const node = new Text();
    node.outerHTML = html.slice(cursor.i, stop);
    cursor.i = stop;
    return node;
  }
}

function parseTagName (cursor: Cursor): string {
  const html = cursor.html;
  if (html[cursor.i] === '!') {
    throw new Error('expect non-command opening');
  }
  if (html[cursor.i] === '/') {
    console.error('html:', html.substr(cursor.i, 20));
    throw new Error('expect non-closing-tag');
  }
  const start = cursor.i;
  for (; cursor.i < html.length; cursor.i++) {
    switch (html[cursor.i]) {
      case '>':
      case '/':
      case ' ':
      case '\t':
      case '\r':
      case '\n':
        return html.slice(start, cursor.i);
    }
  }
  return html.slice(start, cursor.i);
}

function parseAttrName (cursor: Cursor): string {
  const html = cursor.html;
  const start = cursor.i;
  for (; cursor.i < html.length; cursor.i++) {
    switch (html[cursor.i]) {
      case '=':
      case ' ':
      case '\t':
      case '\r':
      case '\n':
      case '/':
      case '>':
        return html.slice(start, cursor.i);
    }
  }
  return html.slice(start, cursor.i);
}

function s (json): string {
  return JSON.stringify(json, null, 2);
}

function parseString (cursor: Cursor, deliminator: string): string {
  const html = cursor.html;
  const start = cursor.i;
  const head = html[start];
  assert(
    head === deliminator,
    `expect string quote ${s(deliminator)}, got ${s(head)}`,
  );
  let acc = deliminator;
  let segmentStart = start + 1;
  for (let i = start + 1; i < html.length; i++) {
    const c = html[i];
    if (c === deliminator) {
      acc += html.slice(segmentStart, i) + c;
      cursor.i = i + 1;
      return acc;
    }
    if (c === '\\') {
      acc += html.slice(segmentStart, i) + '\\' + html[i + 1];
      i++;
      segmentStart = i + 1;
    }
  }
  acc += html.slice(segmentStart, html.length);
  cursor.i = html.length;
  return acc;
}

// reference: https://www.w3.org/wiki/Common_HTML_entities_used_for_typography
const htmlEscapeChars: Array<{
  literal: string;
  alphanumeric: string;
  unicode: string;
}> = [];
[
  // ['Literal', 'Alphanumeric value', 'Unicode value'],
  ['¢', '&cent;'],
  ['£', '&pound;'],
  ['§', '&sect;'],
  ['©', '&copy;'],
  ['« »', '&laquo; &raquo;'],
  ['®', '&reg;'],
  ['°', '&deg;'],
  ['±', '&plusmn;'],
  ['¶', '&para;'],
  ['·', '&middot;'],
  ['½', '&frac12;'],
  ['–', '&ndash;'],
  ['—', '&mdash;'],
  ['‘ ’', '&lsquo; &rsquo;'],
  ['‚', '&sbquo;'],
  ['“ ”', '&ldquo; &rdquo;'],
  ['„', '&bdquo;'],
  ['† ‡', '&dagger; &Dagger;'],
  ['•', '&bull;'],
  ['…', '&hellip;'],
  ['′ ″', '&prime; &Prime;'],
  ['€', '&euro;'],
  ['™', '&trade;'],
  ['≈', '&asymp;'],
  ['≠', '&ne;'],
  ['≤ ≥', '&le; &ge;'],
  ['< >', '&lt; &gt;'],
  ["'", '&apos;'],
  ['"', '&quot;'],
].forEach((tuple) => {
  const alphanumerics = tuple[1].split(' ');
  tuple[0].split(' ').forEach((literal, i) => {
    htmlEscapeChars.push({
      literal,
      alphanumeric: alphanumerics[i],
      unicode: `&#${literal.charCodeAt(0)};`,
    });
  });
});

/**
 * parse decimal numeric entity like &#39; starting at html[start]
 * */
function parseDecimalEntity (
  html: string,
  start: number,
): { char: string; end: number } | undefined {
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    switch (c) {
      case ';': {
        if (i === start) {
          return;
        }
        const code = parseInt(html.slice(start, i), 10);
        return { char: String.fromCharCode(code), end: i + 1 };
      }
      case '0':
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9':
        continue;
      default:
        return;
    }
  }
}

/**
 * parse hex numeric entity like &#x27; starting at html[start]
 * */
function parseHexEntity (
  html: string,
  start: number,
): { char: string; end: number } | undefined {
  for (let i = start; i < html.length; i++) {
    const c = html[i];
    switch (c) {
      case ';': {
        if (i === start) {
          return;
        }
        const code = parseInt(html.slice(start, i), 16);
        return { char: String.fromCharCode(code), end: i + 1 };
      }
      case '0':
      case '1':
      case '2':
      case '3':
      case '4':
      case '5':
      case '6':
      case '7':
      case '8':
      case '9':
      case 'a':
      case 'b':
      case 'c':
      case 'd':
      case 'e':
      case 'f':
      case 'A':
      case 'B':
      case 'C':
      case 'D':
      case 'E':
      case 'F':
        continue;
      default:
        return;
    }
  }
}

function parseHTMLString (cursor: Cursor, deliminator: string): string {
  const html = cursor.html;
  const start = cursor.i;
  const head = html[start];
  assert(
    head === deliminator,
    `expect string quote ${s(deliminator)}, got ${s(head)}`,
  );
  let acc = '';
  let segmentStart = start + 1;
  char_loop: for (let i = start + 1; i < html.length; i++) {
    const char = html[i];
    if (char === '&') {
      if (html.startsWith('&amp;', i)) {
        acc += html.slice(segmentStart, i) + '&';
        i += '&amp;'.length - 1;
        segmentStart = i + 1;
        continue char_loop;
      }
      if (html[i + 1] === '#') {
        // numeric entity: &#39; or &#x27;
        const isHex = html[i + 2] === 'x' || html[i + 2] === 'X';
        const entity = isHex
          ? parseHexEntity(html, i + 3)
          : parseDecimalEntity(html, i + 2);
        if (entity) {
          acc += html.slice(segmentStart, i) + entity.char;
          i = entity.end - 1;
          segmentStart = i + 1;
          continue char_loop;
        }
      }
      for (const escapeChar of htmlEscapeChars) {
        if (html.startsWith(escapeChar.alphanumeric, i)) {
          acc += html.slice(segmentStart, i) + escapeChar.literal;
          i += escapeChar.alphanumeric.length - 1;
          segmentStart = i + 1;
          continue char_loop;
        }
      }
    }
    if (char === deliminator) {
      acc += html.slice(segmentStart, i);
      cursor.i = i + 1;
      return acc;
    }
  }
  throw new Error(
    'missing terminating string deliminator ' + JSON.stringify(deliminator),
  );
}

function escapeHTMLString (text: string, deliminator: string): string {
  text = text.replace(/&/g, '&amp;');
  for (const escapeChar of htmlEscapeChars) {
    if (deliminator === '"' && escapeChar.literal === "'") {
      continue;
    }
    if (deliminator === "'" && escapeChar.literal === '"') {
      continue;
    }
    text = text.split(escapeChar.literal).join(escapeChar.alphanumeric);
  }
  return text;
}

function parseAttrWhitespace (cursor: Cursor): string {
  const html = cursor.html;
  const c = html[cursor.i];
  switch (c) {
    case ' ':
    case '\t':
    case '\r':
    case '\n': {
      const start = cursor.i;
      for (; cursor.i < html.length; cursor.i++) {
        switch (html[cursor.i]) {
          case ' ':
          case '\t':
          case '\r':
          case '\n':
            break;
          default:
            return html.slice(start, cursor.i);
        }
      }
      return html.slice(start, cursor.i);
    }
    default:
      return '';
  }
}

function toLowerAsciiCode (c: number): number {
  return c >= 65 && c <= 90 ? c + 32 : c;
}

function isWhitespace (c: string): boolean {
  switch (c) {
    case ' ':
    case '\t':
    case '\r':
    case '\n':
      return true;
    default:
      return false;
  }
}

function parseAttrValueUnquoted (cursor: Cursor): string {
  const html = cursor.html;
  const start = cursor.i;
  for (; cursor.i < html.length; cursor.i++) {
    switch (html[cursor.i]) {
      case '>':
      case ' ':
      case '\t':
      case '\r':
      case '\n':
        return html.slice(start, cursor.i);
    }
  }
  return html.slice(start, cursor.i);
}

function parseAttrValue (cursor: Cursor): {
  value: string;
  deliminator: string;
} {
  const html = cursor.html;
  const c = html[cursor.i];
  switch (c) {
    case '"':
    case "'": {
      const value = parseHTMLString(cursor, c);
      return { value, deliminator: c };
    }
    case '/': {
      const start = cursor.i;
      let end = start + 1;
      for (let i = start + 1; i < html.length; i++) {
        const nextChar = html[i];
        if (isWhitespace(nextChar)) {
          break;
        }
        if (nextChar === '>') {
          break;
        }
        if (nextChar === '/' && html[i + 1] === '>') {
          end = i + 1;
          cursor.i = i;
          return { value: html.slice(start, end), deliminator: '' };
        }
        end = i + 1;
      }
      cursor.i = end;
      return { value: html.slice(start, end), deliminator: '' };
    }
    default: {
      const value = parseAttrValueUnquoted(cursor);
      return { value, deliminator: '' };
    }
  }
}

export interface Attr {
  name: string;
  extraAfterName?: string;
  extraBeforeValue?: string;
  value?: string;
  deliminator?: string;
}

export class Attributes extends Node {
  // to preserve spaces
  attrs: Array<Attr | string> = [];

  textContent: null = null;

  clone (): this {
    const node = newObject(this);
    node.attrs = this.attrs.map((attr) =>
      typeof attr === 'string' ? attr : { ...attr },
    );
    node.childNodes = Node.cloneChildNodes(this);
    return node;
  }

  get outerHTML (): string {
    let html = '';
    this.attrs.forEach((attrOrSpace) => {
      if (typeof attrOrSpace === 'string') {
        const space: string = attrOrSpace;
        html += space;
      } else {
        const attr: Attr = attrOrSpace;
        const { name, extraAfterName, extraBeforeValue, value } = attr;
        const deliminator = attr.deliminator || '';
        html += name;
        if (typeof extraAfterName === 'string') {
          html += extraAfterName;
        }
        if (typeof value === 'string') {
          html += '=';
          if (typeof extraBeforeValue === 'string') {
            html += extraBeforeValue;
          }
          const val = escapeHTMLString(value, deliminator);
          html += `${deliminator}${val}${deliminator}`;
        }
      }
    });
    return html;
  }

  get minifiedOuterHTML (): string {
    let html = '';
    this.attrs.forEach((attr) => {
      if (typeof attr === 'string') {
        return;
      }
      const { name, value } = attr;
      html += ' ' + name;
      if (typeof value === 'string') {
        const deliminator = attr.deliminator || '';
        const val = escapeHTMLString(value, deliminator);
        html += `=${deliminator}${val}${deliminator}`;
      }
    });
    return html;
  }

  forEachAttr (f: (attr: Attr) => void) {
    this.attrs.forEach((attr) => {
      if (typeof attr === 'object') {
        f(attr);
      }
    });
  }

  toObject (): Record<string, string> {
    const attrs: Record<string, string> = {};
    this.forEachAttr((attr) => {
      attrs[attr.name] = attr.value!;
    });
    return attrs;
  }

  hasName (name: string): boolean {
    return this.attrs.some(
      (attr) => typeof attr === 'object' && attr.name === name,
    );
  }

  getValue (name: string): string | undefined {
    const attr = this.attrs.find(
      (attr) => typeof attr === 'object' && attr.name === name,
    ) as Attr;
    if (!attr) {
      return;
    }
    const value = attr.value;
    if (!value) {
      return;
    }
    return value;
  }

  setValue (name: string, value?: string, deliminator?: string) {
    for (const attr of this.attrs) {
      if (typeof attr === 'object' && attr.name === name) {
        attr.value = value;
        attr.deliminator = deliminator;
        return;
      }
    }
    this.attrs.push(' ');
    this.attrs.push({ name, value, deliminator });
  }

  static parse (cursor: Cursor): Attributes {
    const attributes = new Attributes();
    const html = cursor.html;
    while (cursor.i < html.length) {
      const c = html[cursor.i];
      switch (c) {
        case ' ':
        case '\t':
        case '\r':
        case '\n':
          attributes.attrs.push(parseAttrWhitespace(cursor));
          continue;
        case '/':
        case '>':
          return attributes;
        default: {
          let attr: Attr;
          switch (c) {
            case '"':
            case "'": {
              const data = parseString(cursor, c);
              attr = {
                name: data,
                value: undefined,
                deliminator: undefined,
              };
              // check extra string quote
              if (html[cursor.i] === c) {
                // extra string quote, e.g.:
                // <li class=" visible-country-us"">
                cursor.i++;
              }
              break;
            }
            default: {
              attr = {
                name: parseAttrName(cursor),
                value: undefined,
                deliminator: undefined,
              };
            }
          }
          attributes.attrs.push(attr);
          if (html[cursor.i] !== '=') {
            const whitespace = parseAttrWhitespace(cursor);
            if (whitespace) {
              attr.extraAfterName = whitespace;
            }
          }
          if (html[cursor.i] === '=') {
            cursor.i++;
            const whitespace = parseAttrWhitespace(cursor);
            if (whitespace) {
              attr.extraBeforeValue = whitespace;
            }
            const { value, deliminator } = parseAttrValue(cursor);
            attr.value = value;
            attr.deliminator = deliminator;
            // check extra string quote
            switch (deliminator) {
              case '"':
              case "'":
                if (html[cursor.i] === deliminator) {
                  // extra string quote, e.g.:
                  // <li class=" visible-country-us"">
                  attributes.attrs.push(deliminator);
                  cursor.i++;
                }
                break;
            }
          }
        }
      }
    }
    return attributes;
  }
}

// block elements that implicitly close an open <p> element
const blockTags = [
  'address',
  'article',
  'aside',
  'blockquote',
  'details',
  'div',
  'dl',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hgroup',
  'hr',
  'main',
  'menu',
  'nav',
  'ol',
  'p',
  'pre',
  'search',
  'section',
  'table',
  'ul',
];

// start tags that implicitly close the given element (HTML optional end tag rules)
function getImplicitlyClosingTags (tagName: string): string[] | undefined {
  switch (tagName) {
    case 'li':
      return ['li'];
    case 'dt':
    case 'dd':
      return ['dt', 'dd'];
    case 'td':
    case 'th':
      return ['td', 'th', 'tr', 'thead', 'tbody', 'tfoot'];
    case 'tr':
      return ['tr', 'thead', 'tbody', 'tfoot'];
    case 'thead':
      return ['tbody', 'tfoot'];
    case 'tbody':
      return ['tbody', 'tfoot'];
    case 'caption':
    case 'colgroup':
      return ['caption', 'colgroup', 'thead', 'tbody', 'tfoot', 'tr'];
    case 'option':
      return ['option', 'optgroup'];
    case 'optgroup':
      return ['optgroup'];
    case 'rt':
    case 'rp':
      return ['rt', 'rp'];
    case 'p':
      return blockTags;
  }
}

function noBody (tagName: string) {
  switch (tagName) {
    case 'br':
    case 'input':
    case 'meta':
    case 'img':
    case 'link':
    case 'base':
    case 'hr':
    case 'area':
    case 'col':
    case 'track':
    case 'wbr':
    case 'source':
    // inside object
    case 'param':
    case 'embed':
      return true;
    default:
      return false;
  }
}

/**
 * parse until the body of the element (not recursively)
 * */
function parseHTMLElementHead (cursor: Cursor): HTMLElement {
  const html = cursor.html;
  assert(html[cursor.i] === '<', 'expect tag open bracket');
  cursor.i++;
  /* tslint:disable:no-use-before-declare */
  const node = new HTMLElement();
  /* tslint:enable:no-use-before-declare */
  if (html[cursor.i] === '/') {
    // extra closing tag, invalid html
    node.extraClosing = true;
    cursor.i++;
  }
  node.tagName = parseTagName(cursor);
  if (html[cursor.i] !== '>' && html[cursor.i] !== '/') {
    node.attributes = Attributes.parse(cursor);
  }
  if (html.startsWith('/>', cursor.i)) {
    node.noBody = true;
    cursor.i += 2;
    return node;
  }
  // html starts with '>'
  cursor.i++;
  return node;
}

/**
 * matches a closing tag at the start of html and returns its length (0 if no match)
 * tolerates whitespace before `>` and is case-insensitive on the tag name
 * */
function matchCloseTag (cursor: Cursor, tagName: string): number {
  const html = cursor.html;
  const start = cursor.i;
  if (html.length - start <= tagName.length + 2) {
    return 0;
  }
  if (!html.startsWith('</', start)) {
    return 0;
  }
  // compare the tag name case-insensitively (ASCII)
  for (let i = 0; i < tagName.length; i++) {
    if (
      toLowerAsciiCode(html.charCodeAt(start + 2 + i)) !==
      toLowerAsciiCode(tagName.charCodeAt(i))
    ) {
      return 0;
    }
  }
  // expect optional whitespace then '>'
  for (let i = start + 2 + tagName.length; i < html.length; i++) {
    const c = html[i];
    if (c === '>') {
      return i + 1 - start;
    }
    switch (c) {
      case ' ':
      case '\t':
      case '\r':
      case '\n':
        break;
      default:
        return 0;
    }
  }
  return 0;
}

/**
 * start from end of body, must not be still inside open tag
 * */
function parseHTMLElementTail (
  cursor: Cursor,
  node: HTMLElement,
  tagName: string,
): void {
  const html = cursor.html;
  assert(html[cursor.i] === '<', 'expect tag close bracket');
  const closeTagLength = matchCloseTag(cursor, tagName);
  if (closeTagLength > 0) {
    // normal close
    node.notClosed = false;
    cursor.i += closeTagLength;
  } else {
    // auto repair close
    node.notClosed = true;
    if (config.debug) {
      console.log('auto repair:', node);
    }
  }
}

export function isTagName (node: Node, tagName: string): boolean {
  /* tslint:disable:no-use-before-declare */
  return node instanceof HTMLElement && node.isTagName(tagName);
  /* tslint:enable:no-use-before-declare */
}

export function isAnyTagName (node: Node, tagNames: string[]): boolean {
  /* tslint:disable:no-use-before-declare */
  return node instanceof HTMLElement && node.isAnyTagName(tagNames);
  /* tslint:enable:no-use-before-declare */
}

export class HTMLElement extends Node {
  tagName: string;
  parentElement?: HTMLElement;
  noBody?: boolean;
  attributes?: Attributes;
  /* auto repair */
  notClosed = true;
  extraClosing?: boolean;

  clone (): this {
    const node = newObject(this);
    node.tagName = this.tagName;
    node.noBody = this.noBody;
    node.attributes = this.attributes?.clone();
    node.notClosed = this.notClosed;
    node.extraClosing = this.extraClosing;
    node.childNodes = this.childNodes
      ? this.childNodes.map((child) => {
          child = child.clone();
          if (child instanceof HTMLElement) {
            child.parentElement = node;
          }
          return child;
        })
      : this.childNodes;
    return node;
  }

  get innerHTML (): string {
    if (!this.childNodes) {
      return '';
    }
    return this.childNodes.reduce((acc, c) => acc + c.outerHTML, '');
  }

  get outerHTML (): string {
    if (this.extraClosing) {
      return (
        (config.autoRepair ? '' : `</${this.tagName}>`) +
        (this.childNodes || []).map((node) => node.outerHTML).join('')
      );
    }
    let html = `<${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.outerHTML;
    }
    if (this.noBody) {
      html += '/>';
      return html;
    }
    html += '>';
    (this.childNodes || []).forEach((node) => (html += node.outerHTML));
    if (
      !noBody(this.tagName.toLowerCase()) &&
      (config.autoRepair || !this.notClosed)
    ) {
      html += `</${this.tagName}>`;
    }
    return html;
  }

  get minifiedOuterHTML (): string {
    if (this.extraClosing) {
      return (
        '' + (this.childNodes || []).map((node) => node.outerHTML).join('')
      );
    }
    let html = `<${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.minifiedOuterHTML;
    }
    if (this.noBody) {
      html += '/>';
      return html;
    }
    html += '>';
    if (this.childNodes) {
      this.childNodes.forEach((node) => (html += node.minifiedOuterHTML));
    }
    if (
      !noBody(this.tagName.toLowerCase()) &&
      (config.autoRepair || !this.notClosed)
    ) {
      html += `</${this.tagName}>`;
    }
    return html;
  }

  get textContent (): string {
    let text = '';
    if (this.childNodes) {
      this.childNodes.forEach((node) => (text += node.textContent));
    }
    return text;
  }

  /**
   * @param tagName assume to be in lower case
   * TODO optimize this part if possible
   * */
  isTagName (tagName: string): boolean {
    return this.tagName.toLowerCase() === tagName;
  }

  /**
   * @param tagNames assume to be in lower case
   * TODO optimize this part if possible
   * */
  isAnyTagName (tagNames: string[]): boolean {
    const tagName = this.tagName.toLowerCase();
    return tagNames.some((tag) => tag === tagName);
  }

  hasText (): boolean {
    if (this.childNodes) {
      return this.childNodes.some(
        (node) =>
          node instanceof Text ||
          (node instanceof HTMLElement && node.hasText()),
      );
    }
    return false;
  }

  /**
   * not including this element
   * */
  getElementsByTagName (tagName: string): HTMLElement[] {
    const elements: HTMLElement[] = [];
    walkNode(this, (node) => {
      if (node !== this && isTagName(node, tagName)) {
        elements.push(node as HTMLElement);
      }
    });
    return elements;
  }

  /**
   * not including this element
   * */
  hasElementByTagName (tagName: string): boolean {
    const f = (node: Node) =>
      (node !== this && isTagName(node, tagName)) ||
      (node.childNodes ? node.childNodes.some(f) : false);
    return f(this);
  }

  /**
   * not including this element
   * */
  hasElementByAnyTagName (tagNames: string[]): boolean {
    const f = (node: Node) =>
      (node !== this && isAnyTagName(node, tagNames)) ||
      (node.childNodes ? node.childNodes.some(f) : false);
    return f(this);
  }

  setAttribute (name: string, value?: string, deliminator?: string) {
    if (!this.attributes) {
      this.attributes = new Attributes();
    }
    this.attributes.setValue(name, value, deliminator);
  }

  addClass (className: string) {
    let value = this.attributes?.getValue('class');
    value = value ? value + ' ' + className : className;
    const deliminator = value.includes(' ') ? '"' : undefined;
    this.setAttribute('class', value, deliminator);
  }

  static parse (cursor: Cursor /* TODO ,parent:Node*/): Node {
    const html = cursor.html;
    const node = parseHTMLElementHead(cursor);
    if (node.extraClosing) {
      // TODO distinct auto closing and extra closing
      // only consume its own tag head; do not swallow the rest of the document
      return node;
    }
    const tagName = node.tagName.toLowerCase();
    if (tagName === 'style') {
      return continueParseStyleFromHTMLElement(cursor, node);
    }
    if (tagName === 'script') {
      return continueParseScriptFromHTMLElement(cursor, node);
    }
    if (node.noBody || noBody(tagName)) {
      return node;
    }
    node.childNodes = [];
    const closeTagHTML = `</${node.tagName}>`;
    for (; cursor.i < html.length;) {
      const c = html[cursor.i];
      if (c === '<') {
        // meet open/close tag
        if (html.startsWith('</', cursor.i)) {
          // close node
          const closeTagLength = matchCloseTag(cursor, node.tagName);
          if (closeTagLength > 0) {
            // normal close
            node.notClosed = false;
            cursor.i += closeTagLength;
            break;
          } else {
            // auto repair close
            if (config.debug) {
              console.log('auto repair:', {
                /* tslint:disable:no-use-before-declare */
                level: parseLevel,
                /* tslint:enable:no-use-before-declare */
                expect: closeTagHTML,
                html: html
                  .substr(cursor.i, 10)
                  .replace(/>.*/g, '>')
                  .split('\n')[0],
              });
            }
            const saved = cursor.i;
            const data = HTMLElement.parse(cursor);
            if (data instanceof HTMLElement) {
              if (noBody(data.tagName.toLowerCase())) {
                node.childNodes.push(data);
                continue;
              }
            }
            cursor.i = saved;
            node.notClosed = true;
            if (config.debug) {
              console.log('auto repair:', node);
            }

            break;
          }
        } else {
          // open node
          const closeTags = getImplicitlyClosingTags(tagName);
          // skip command tags (comment / doctype)
          if (closeTags && html[cursor.i + 1] !== '!') {
            const saved = cursor.i;
            cursor.i++;
            const nextTag = parseTagName(cursor);
            cursor.i = saved;
            if (closeTags.includes(nextTag.toLowerCase())) {
              node.notClosed = true;
              break;
            }
          }
          /* tslint:disable:no-use-before-declare */
          const data = parse(Document, cursor);
          /* tslint:enable:no-use-before-declare */
          node.childNodes.push(data);
        }
      } else {
        // meet body content
        const data = parse(Text, cursor);
        node.childNodes.push(data);
      }
    }
    for (const child of node.childNodes) {
      if (child instanceof HTMLElement) {
        child.parentElement = node;
      }
    }
    return node;
  }
}

/**
 * including the given node
 * */
export function getElementByTagName (
  node: Node,
  tagName: string,
): HTMLElement | undefined {
  if (node instanceof HTMLElement && node.isTagName(tagName)) {
    return node;
  }
  if (node.childNodes) {
    for (const child of node.childNodes) {
      const element = getElementByTagName(child, tagName);
      if (element) {
        return element;
      }
    }
  }
}

/**
 * including the given node
 * */
export function getElementsByTagName (
  node: Node,
  tagName: string,
): HTMLElement[] {
  const elements: HTMLElement[] = [];
  walkNode(node, (node) => {
    if (isTagName(node, tagName)) {
      elements.push(node as HTMLElement);
    }
  });
  return elements;
}

/**
 * including the given node
 * */
export function hasElementByTagName (node: Node, tagName: string): boolean {
  const f = (node: Node) =>
    isTagName(node, tagName) ||
    (node.childNodes ? node.childNodes.some(f) : false);
  return f(node);
}

/**
 * including the given node
 * */
export function hasElementByAnyTagName (
  node: Node,
  tagNames: string[],
): boolean {
  const f = (node: Node) =>
    isAnyTagName(node, tagNames) ||
    (node.childNodes ? node.childNodes.some(f) : false);
  return f(node);
}

export class Command extends HTMLElement {
  constructor () {
    super();
    this.noBody = true;
  }

  get outerHTML (): string {
    let html = `<!${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.outerHTML;
    }
    html += `>`;
    return html;
  }

  get minifiedOuterHTML (): string {
    let html = `<!${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.minifiedOuterHTML;
    }
    html += '>';
    return html;
  }

  static parse (cursor: Cursor): HTMLElement {
    const html = cursor.html;
    assert(html[cursor.i] === '<', `expect open command tag ${s('<')}`);
    assert(html[cursor.i + 1] === '!', `expect open command prefix ${s('<!')}`);
    cursor.i += 2;
    const command = new Command();
    command.tagName = parseTagName(cursor);
    if (html[cursor.i] !== '>' && html[cursor.i] !== '/') {
      command.attributes = Attributes.parse(cursor);
    }
    assert(html[cursor.i] === '>', `expect close command tag ${s('>')}`);
    cursor.i++;
    return command;
  }
}

export class Comment extends Command {
  tagName = '';
  content: string;

  clone (): this {
    const node = newObject(this);
    node.content = this.content;
    node.childNodes = Node.cloneChildNodes(this);
    return node;
  }

  get outerHTML (): string {
    return `<!--${this.content}-->`;
  }

  get minifiedOuterHTML (): string {
    return '';
  }

  static parse (cursor: Cursor): Comment {
    const html = cursor.html;
    assert(html[cursor.i] === '<', `expect open comment tag ${s('<')}`);
    assert(html[cursor.i + 1] === '!', `expect open comment prefix ${s('!')}`);
    assert(html[cursor.i + 2] === '-', `expect open comment prefix ${s('-')}`);
    assert(html[cursor.i + 3] === '-', `expect open comment prefix ${s('-')}`);
    const start = cursor.i + 4;
    const end = html.indexOf('-->', start);
    assert(end !== -1, `expect close comment suffix ${s('-->')}`);
    const comment = new Comment();
    comment.content = html.slice(start, end);
    cursor.i = end + 3;
    return comment;
  }
}

function parseStyleComment (cursor: Cursor): string {
  const html = cursor.html;
  assert(html[cursor.i] === '/', `expect start style comment prefix ${s('/')}`);
  assert(
    html[cursor.i + 1] === '*',
    `expect start style comment prefix ${s('*')}`,
  );
  const start = cursor.i + 2;
  const end = html.indexOf('*/', start);
  assert(end !== -1, `expect start style comment suffix ${s('*/')}`);
  cursor.i = end + 2;
  return html.slice(start, end);
}

function parseStyleBody (cursor: Cursor, closeTagHTML: string): string {
  const html = cursor.html;
  let acc = '';
  let segmentStart = cursor.i;
  while (cursor.i < html.length) {
    const i = cursor.i;
    const c = html[i];
    if (c === '/' && html[i + 1] === '*') {
      cursor.i = i;
      const data = parseStyleComment(cursor);
      acc += html.slice(segmentStart, i) + '/*' + data + '*/';
      segmentStart = cursor.i;
      continue;
    }
    // TODO support edge case of different cases, e.g. <style></STYLE>
    if (html.startsWith(closeTagHTML, i)) {
      break;
    }
    cursor.i++;
  }
  acc += html.slice(segmentStart, cursor.i);
  return acc;
}

export abstract class DSLElement extends HTMLElement {
  get textContent (): string {
    return this._textContent;
  }

  set textContent (value: string) {
    this._textContent = value;
  }

  get outerHTML (): string {
    let html = `<${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.outerHTML;
    }
    if (this.noBody) {
      html += '/>';
      return html;
    }
    html += '>';
    html += this.textContent;
    html += `</${this.tagName}>`;
    return html;
  }

  get minifiedOuterHTML (): string {
    let html = `<${this.tagName}`;
    if (this.attributes) {
      html += this.attributes.minifiedOuterHTML;
    }
    if (this.noBody) {
      html += '/>';
      return html;
    }
    html += '>';
    html += this.minifiedTextContent;
    html += `</${this.tagName}>`;
    return html;
  }
  abstract minifiedTextContent: string;
  private _textContent: string;

  clone (): this {
    const node = newObject(this);
    node.tagName = this.tagName;
    node.noBody = this.noBody;
    node.attributes = this.attributes?.clone();
    node.notClosed = this.notClosed;
    node.extraClosing = this.extraClosing;
    node.textContent = this.textContent;
    node.childNodes = Node.cloneChildNodes(this);
    return node;
  }
}

export class Style extends DSLElement {
  get minifiedTextContent (): string {
    const html = this.textContent;
    const cursor: Cursor = { html, i: 0 };
    let acc = '';
    while (cursor.i < html.length) {
      const i = cursor.i;
      const c = html[i];
      switch (c) {
        case '/': {
          if (html[i + 1] === '*') {
            let end = html.indexOf('*/', i + 2);
            if (end === -1) {
              end = html.length;
            }
            cursor.i = end < html.length ? end : i + 1;
            continue;
          }
          acc += c;
          cursor.i++;
          break;
        }
        case '"':
        case "'": {
          const start = cursor.i;
          acc += parseString(cursor, c);
          if (cursor.i === html.length) {
            cursor.i = start + 1;
          }
          continue;
        }
        default: {
          if (
            c.trim().length !== 0 ||
            acc.length === 0 ||
            acc[acc.length - 1].trim().length !== 0
          ) {
            acc += c;
          }
          cursor.i++;
        }
      }
    }
    return acc;
  }
}

function continueParseStyleFromHTMLElement (
  cursor: Cursor,
  node: HTMLElement,
): Style {
  const style = new Style();
  Object.assign(style, node);
  if (style.noBody) {
    return style;
  }
  const closeTagHTML = `</${node.tagName}>`;
  style.textContent = parseStyleBody(cursor, closeTagHTML);
  parseHTMLElementTail(cursor, style, node.tagName);
  return style;
}

export class Script extends DSLElement {
  get minifiedTextContent (): string {
    const html = this.textContent;
    const cursor: Cursor = { html, i: 0 };
    let acc = '';
    while (cursor.i < html.length) {
      const i = cursor.i;
      const c = html[i];
      switch (c) {
        case '/': {
          const nextC = html[i + 1];
          if (nextC === '/') {
            let end = html.indexOf('\n', i);
            if (end === -1) {
              end = html.length;
            }
            cursor.i = end < html.length ? end : i + 1;
            continue;
          }
          if (nextC === '*') {
            let end = html.indexOf('*/', i);
            if (end === -1) {
              end = html.length;
            }
            cursor.i = end < html.length ? end : i + 1;
            continue;
          }
          acc += c;
          cursor.i++;
          break;
        }
        case '"':
        case "'": {
          const start = cursor.i;
          acc += parseString(cursor, c);
          if (cursor.i === html.length) {
            cursor.i = start + 1;
          }
          continue;
        }
        case '`': {
          const start = cursor.i;
          acc += parseStringWithDashQuote(cursor);
          if (cursor.i === html.length) {
            cursor.i = start + 1;
          }
          continue;
        }
        default: {
          if (
            acc.length === 0 ||
            c.trim().length !== 0 ||
            acc[acc.length - 1].trim().length !== 0
          ) {
            acc += c;
          }
          cursor.i++;
        }
      }
    }
    return acc;
  }
}

function parseStringWithDashQuote (cursor: Cursor): string {
  const html = cursor.html;
  assert(
    html[cursor.i] === '`',
    new Error('expect string with dash quote starting quote'),
  );
  let acc = '';
  let segmentStart = cursor.i + 1;
  cursor.i = segmentStart;
  while (cursor.i < html.length) {
    const i = cursor.i;
    const c = html[i];
    if (c === '$' && html[i + 1] === '{') {
      acc += html.slice(segmentStart, i) + '${';
      cursor.i = i + 2;
      const data = parseScriptBody(cursor, '}');
      acc += data;
      if (html[cursor.i] === '}') {
        acc += '}';
        cursor.i++;
      }
      segmentStart = cursor.i;
      continue;
    }
    if (c === '`') {
      acc += html.slice(segmentStart, i);
      cursor.i = i + 1;
      return '`' + acc + '`';
    }
    cursor.i++;
  }
  acc += html.slice(segmentStart, cursor.i);
  return '`' + acc + '`';
}

function parseScriptBody (cursor: Cursor, closeTagHTML: string): string {
  const html = cursor.html;
  let acc = '';
  let segmentStart = cursor.i;
  while (cursor.i < html.length) {
    const i = cursor.i;
    const c = html[i];
    switch (c) {
      case '"':
      case "'": {
        acc += html.slice(segmentStart, i) + parseString(cursor, c);
        segmentStart = cursor.i;
        break;
      }
      case '`': {
        acc += html.slice(segmentStart, i) + parseStringWithDashQuote(cursor);
        segmentStart = cursor.i;
        break;
      }
      case '/': {
        if (html[i + 1] === '/') {
          // single line comment
          const lineStart = i + 2;
          let end = html.indexOf('\n', lineStart);
          if (end === -1) {
            end = html.length;
          }
          acc +=
            html.slice(segmentStart, i) + '//' + html.slice(lineStart, end);
          cursor.i = end;
          segmentStart = cursor.i;
          break;
        }
        if (html[i + 1] === '*') {
          // multiple line comment
          const commentStart = i + 2;
          let end = html.indexOf('*/', commentStart);
          if (end === -1) {
            end = html.length;
          }
          acc +=
            html.slice(segmentStart, i) +
            '/*' +
            html.slice(commentStart, end) +
            '*/';
          cursor.i = end === html.length ? end : end + 2;
          segmentStart = cursor.i;
          break;
        }
        // detect regex
        {
          let nextSlash = i + 1;
          for (; nextSlash < html.length;) {
            if (html[nextSlash] === '/') {
              break;
            }
            if (html[nextSlash] === '\\') {
              nextSlash += 2;
            } else {
              nextSlash++;
            }
          }
          if (nextSlash !== -1 && nextSlash < html.length) {
            const end = nextSlash + 1;
            const regexp = html.slice(i, end);
            try {
              // tslint:disable:no-eval
              // TODO parse regex instead of using eval
              const x = eval(regexp);
              // tslint:enable:no-eval
              if (x instanceof RegExp) {
                acc += html.slice(segmentStart, i) + regexp;
                cursor.i = end;
                segmentStart = cursor.i;
                break;
              }
              // not regex
            } catch (e) {
              // not regex
            }
          }
        }
        // not comment nor regex
        cursor.i++;
        break;
      }
      default:
        if (html.startsWith(closeTagHTML, i)) {
          acc += html.slice(segmentStart, i);
          cursor.i = i;
          return acc;
        }
        cursor.i++;
    }
  }
  acc += html.slice(segmentStart, cursor.i);
  return acc;
}

function parseJSONScriptBody (cursor: Cursor, closeTagHTML: string): string {
  // TODO escape string
  const html = cursor.html;
  const start = cursor.i;
  let end = html.indexOf(closeTagHTML, start);
  if (end === -1) {
    end = html.length;
  }
  cursor.i = end;
  return html.slice(start, end);
}

function continueParseScriptFromHTMLElement (
  cursor: Cursor,
  node: HTMLElement,
): Script {
  const script = new Script();
  Object.assign(script, node);
  if (script.noBody) {
    return script;
  }
  const closeTagHTML = `</${node.tagName}>`;
  if (script.attributes?.getValue('type') === 'application/json') {
    script.textContent = parseJSONScriptBody(cursor, closeTagHTML);
  } else {
    script.textContent = parseScriptBody(cursor, closeTagHTML);
  }
  parseHTMLElementTail(cursor, script, node.tagName);
  return script;
}

export class Document extends Node {
  childNodes: Node[] = [];

  clone (): this {
    const node = newObject(this);
    node.childNodes = Node.cloneChildNodes(this) || [];
    return node;
  }

  get outerHTML (): string {
    return this.childNodes.map((node) => node.outerHTML).join('');
  }

  get minifiedOuterHTML (): string {
    return this.childNodes.map((node) => node.minifiedOuterHTML).join('');
  }

  get textContent (): string {
    return this.childNodes.map((node) => node.textContent).join('');
  }

  static parse (cursor: Cursor): Node {
    const html = cursor.html;
    if (html[cursor.i] === '<') {
      if (html[cursor.i + 1] === '!') {
        if (html[cursor.i + 2] === '-' && html[cursor.i + 3] === '-') {
          return parse(Comment, cursor);
        }
        // not '<!--'
        return parse(Command, cursor);
      }
      // not '<!'
      return parse(HTMLElement, cursor);
    }
    // not '<'
    return parse(Text, cursor);
  }
}

let parseLevel = 0;

function parse<T extends Node> (context: NodeConstructor<T>, cursor: Cursor): T {
  if (config.dev || config.debugStream) {
    return parseWithLogging(context, cursor);
  }
  return context.parse(cursor);
}

function parseWithLogging<T extends Node> (
  context: NodeConstructor<T>,
  cursor: Cursor,
): T {
  if (config.dev) {
    const prefix = ' '.repeat(parseLevel * 2);
    console.log(prefix + 'enter context:', context.name);
  }
  if (config.debugStream) {
    console.log(
      '|>>>:html(first-10)|',
      cursor.html.slice(cursor.i, cursor.i + 10),
      '|html:<<<|',
    );
    /*
    console.log({
      len: cursor.html.length,
      s: s(cursor.html),
      i: cursor.i,
      0: cursor.html.charCodeAt(cursor.i),
      1: cursor.html.charCodeAt(cursor.i + 1),
    });
    */
  }
  parseLevel++;
  const data = context.parse(cursor);
  parseLevel--;
  if (config.dev) {
    const prefix = ' '.repeat(parseLevel * 2);
    console.log(prefix + 'leave context:', context.name);
  }
  if (config.debugStream) {
    console.log(
      '|>>>:res(first-10)|',
      cursor.html.slice(cursor.i, cursor.i + 10),
      '|res:<<<|',
    );
    console.log('|>>>:data|');
    logNode(data);
    console.log('|data:<<<|');
  }
  return data;
}

export function parseHtmlDocument (html: string, skipTrim = false): Document {
  if (!skipTrim) {
    // to escape 5 leading 0xFEFF
    html = html.trimLeft();
  }
  const root = new Document();
  const cursor: Cursor = { html, i: 0 };
  for (; cursor.i < cursor.html.length;) {
    root.childNodes.push(
      parse(cursor.html[cursor.i] === '<' ? Document : Text, cursor),
    );
  }
  return root;
}

/**@deprecated*/
export let parseHtml = parseHtmlDocument;

/* for debug */
export function wrapNode (node: Node) {
  const constructor = (node as any as HTMLElement)
    .constructor as NodeConstructor<any>;
  const name = constructor.name;
  return {
    name,
    node: {
      ...node,
      childNodes: node.childNodes
        ? node.childNodes.map((node) => wrapNode(node))
        : [],
    },
  };
}

export function logNode (node: Node) {
  console.log(JSON.stringify(wrapNode(node), null, 2));
}

// for easy reference
export let NodeClasses: Array<typeof Node> = [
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
