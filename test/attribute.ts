import { readFileSync } from 'fs'
import { HTMLElement, parseHtmlDocument } from '../src'
import { describe, it, test } from 'node:test'
import * as assert from 'node:assert'

test('distinguish empty attribute values from missing values', () => {
  let doc = parseHtmlDocument(`<option value="" selected>Choose</option>`)
  let option = doc.childNodes[0] as HTMLElement
  let attrs = option.attributes!
  assert.strictEqual(attrs.getValue('value'), '')
  assert.strictEqual(attrs.getValue('selected'), undefined)
  assert.strictEqual(attrs.getValue('title'), undefined)
})

test('escape attribute string', () => {
  let html = readFileSync('examples/escape-attribute-quote.html').toString()
  let doc = parseHtmlDocument(html)

  let elements = doc.childNodes.filter(node => node instanceof HTMLElement)

  let div1 = elements[0] as HTMLElement
  let div2 = elements[1] as HTMLElement
  let div3 = elements[2] as HTMLElement

  let title = div1.attributes?.getValue('title')
  assert.equal(
    title,
    '/ normal text \\',
    "should not escape string by '\\' but got " + JSON.stringify(title),
  )

  title = div2.attributes?.getValue('title')
  assert.equal(
    title,
    `"'double'"`,
    'should escape string with &quot; but got ' + JSON.stringify(title),
  )

  title = div3.attributes?.getValue('title')
  assert.equal(
    title,
    'a&b',
    'should not escape when not needed but got ' + JSON.stringify(title),
  )
})

describe('parse numeric html entities in attribute', () => {
  function parseTitle (input: string): string | undefined {
    let doc = parseHtmlDocument(/* html */ `<div title="${input}"></div>`)
    let div = doc.childNodes[0] as HTMLElement
    return div.attributes?.getValue('title')
  }

  it('parse mixed text with entities', () => {
    assert.equal(parseTitle(`A &#39;x&#39; B &#65;C`), `A 'x' B AC`)
  })
  it('parse decimal entity', () => {
    assert.equal(parseTitle(`&#39;`), `'`)
  })
  it('parse decimal entity with leading zero', () => {
    assert.equal(parseTitle(`&#039;`), `'`)
  })
  it('parse hex entity', () => {
    assert.equal(parseTitle(`&#x27;`), `'`)
  })
  it('parse hex entity with letters', () => {
    assert.equal(parseTitle(`&#x3f;`), `?`)
  })
  it('parse uppercase X hex entity', () => {
    assert.equal(parseTitle(`&#X27;`), `'`)
  })
  it('map c1 control numeric reference to windows-1252', () => {
    assert.equal(parseTitle(`&#128;`), `€`)
    assert.equal(parseTitle(`&#x80;`), `€`)
  })
  it('parse numeric entity without trailing semicolon', () => {
    assert.equal(parseTitle(`&#39`), `'`)
    assert.equal(parseTitle(`&#65`), `A`)
    assert.equal(parseTitle(`&#x41`), `A`)
    assert.equal(parseTitle(`&#65C`), `AC`)
  })
  it('parse invalid numeric entity', () => {
    assert.equal(parseTitle(`&#;`), `&#;`)
    assert.equal(parseTitle(`&#x;`), `&#x;`)
    assert.equal(parseTitle(`&#12g;`), `\fg;`)
  })
})

describe('decode named html entities in attribute', () => {
  function parseTitle (input: string): string | undefined {
    let doc = parseHtmlDocument(/* html */ `<div title="${input}"></div>`)
    let div = doc.childNodes[0] as HTMLElement
    return div.attributes?.getValue('title')
  }

  it('decode named entities', () => {
    assert.equal(parseTitle(`&amp; &lt; &gt; &quot; &apos;`), `& < > " '`)
    assert.equal(parseTitle(`&nbsp;`), `\u00a0`)
    assert.equal(parseTitle(`&colon;`), `:`)
    assert.equal(parseTitle(`&NewLine;`), `\n`)
  })
  it('decode entities in a single pass', () => {
    assert.equal(parseTitle(`&amp;lt;`), `&lt;`)
  })
  it('keep unknown named entities as literal', () => {
    assert.equal(parseTitle(`&nonsense;`), `&nonsense;`)
    assert.equal(parseTitle(`&nonsense;&amp;`), `&nonsense;&`)
  })
  it('decode legacy named entities without trailing semicolon', () => {
    assert.equal(parseTitle(`&amp`), `&`)
    assert.equal(parseTitle(`&amp `), `& `)
    assert.equal(parseTitle(`&copy 2020`), `© 2020`)
    assert.equal(parseTitle(`&not`), `¬`)
  })
  it('keep legacy named entities literal before alphanumeric or equals', () => {
    assert.equal(parseTitle(`&ampx`), `&ampx`)
    assert.equal(parseTitle(`&amp=`), `&amp=`)
    assert.equal(parseTitle(`&notit`), `&notit`)
  })
})

describe('recover unterminated quoted attribute value', () => {
  it('stop before tag close and keep following element', () => {
    let doc = parseHtmlDocument(`<div class="foo><p>hi</p>`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.tagName, `div`)
    assert.equal(div.attributes?.getValue('class'), `foo`)
    let p = div.childNodes?.[0] as HTMLElement
    assert.equal(p.tagName, `p`)
    assert.equal(p.textContent, `hi`)
    assert.equal(div.outerHTML, `<div class="foo"><p>hi</p>`)
  })
  it('stop before tag close at end of input', () => {
    let doc = parseHtmlDocument(`<div class="foo>`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('class'), `foo`)
    assert.equal(div.outerHTML, `<div class="foo">`)
  })
  it('keep greater-than sign when the quote is closed', () => {
    let html = `<div title="a > b">x</div>`
    let doc = parseHtmlDocument(html)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('title'), `a > b`)
    assert.equal(div.textContent, `x`)
  })
  it('treat markup boundary inside quote as unterminated quote', () => {
    let doc = parseHtmlDocument(`<div class="foo><p id="x">hi`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('class'), `foo`)
    let p = div.childNodes?.[0] as HTMLElement
    assert.equal(p.tagName, `p`)
    assert.equal(p.attributes?.getValue('id'), `x`)
    assert.equal(p.textContent, `hi`)
  })
  it('keep less-than sign in closed double-quoted attribute', () => {
    let doc = parseHtmlDocument(`<div title="a < b">x</div>`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('title'), `a < b`)
    assert.equal(div.textContent, `x`)
  })
  it('keep adjacent less-than sign in closed double-quoted attribute', () => {
    let doc = parseHtmlDocument(`<div title="a<b">x</div>`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('title'), `a<b`)
    assert.equal(div.textContent, `x`)
  })
  it('stop before inner tag open', () => {
    let doc = parseHtmlDocument(`<div class="foo<p>hi`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('class'), `foo`)
    let p = div.childNodes?.[0] as HTMLElement
    assert.equal(p.tagName, `p`)
    assert.equal(p.textContent, `hi`)
  })
  it('stop at end of input without tag close', () => {
    let doc = parseHtmlDocument(`<div title="a`)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.tagName, `div`)
    assert.equal(div.attributes?.getValue('title'), `a`)
  })
  it('recover single-quoted attribute value', () => {
    let doc = parseHtmlDocument(`<a href='x>`)
    let a = doc.childNodes[0] as HTMLElement
    assert.equal(a.tagName, `a`)
    assert.equal(a.attributes?.getValue('href'), `x`)
    assert.equal(a.outerHTML, `<a href='x'>`)
  })
  it('keep closed attribute before whitespace', () => {
    let html = `<div class="foo" >x</div>`
    let doc = parseHtmlDocument(html)
    let div = doc.childNodes[0] as HTMLElement
    assert.equal(div.attributes?.getValue('class'), `foo`)
    assert.equal(div.textContent, `x`)
    assert.equal(div.outerHTML, html)
  })
})

test('add attribute', () => {
  let input = /* html */ `<a data-href="link" href="/profile.html">text</a>`
  let href = '/profile.html?id=1'
  let expected = /* html */ `<a data-href="link" href="/profile.html?id=1">text</a>`

  let doc = parseHtmlDocument(input)
  let a: HTMLElement = doc.childNodes[0] as any
  assert.equal(a.outerHTML, input, 'the a should be parsed and reconstructed')

  a.setAttribute('href', href, '"')
  assert.equal(a.outerHTML, expected, 'the href should be updated')
})

test('update attribute', () => {
  let input = /* html */ `<a data-href="link" href="/profile.html">text</a>`
  let href = '/profile.html?id=1'
  let expected = /* html */ `<a data-href="link" href="/profile.html?id=1">text</a>`

  let doc = parseHtmlDocument(input)
  let a: HTMLElement = doc.childNodes[0] as any
  assert.equal(a.outerHTML, input, 'the a should be parsed and reconstructed')

  a.setAttribute('href', href, '"')
  assert.equal(a.outerHTML, expected, 'the href should be updated')
})

test('add class', () => {
  let doc = parseHtmlDocument(`<a>text</a>`)
  let a: HTMLElement = doc.childNodes[0] as any
  assert.equal(
    a.outerHTML,
    `<a>text</a>`,
    'the a should be parsed and reconstructed',
  )

  a.addClass('a b')
  assert.equal(
    a.outerHTML,
    `<a class="a b">text</a>`,
    'the class attribute should be added',
  )

  a.addClass('c')
  assert.equal(
    a.outerHTML,
    `<a class="a b c">text</a>`,
    'the class attribute should be updated',
  )
})
