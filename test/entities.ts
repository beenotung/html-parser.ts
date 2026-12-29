import { HTMLElement, parseHtmlDocument } from '../src'
import { describe, it } from 'node:test'
import * as assert from 'node:assert'

describe('decode html entities in text content', () => {
  it('decode named and numeric entities', () => {
    let html = `<p>a &amp; b &#39; c &nbsp; d &hellip; &acE; &Afr;</p>`
    let doc = parseHtmlDocument(html)
    let p = doc.childNodes[0] as HTMLElement
    assert.equal(p.textContent, `a & b ' c \u00a0 d … \u223e\u0333 𝔄`)
    assert.equal(p.outerHTML, html)
  })
  it('decode astral numeric entity as a surrogate pair', () => {
    let html = `<p>&#x1F600;</p>`
    let doc = parseHtmlDocument(html)
    let p = doc.childNodes[0] as HTMLElement
    assert.equal(p.textContent, `😀`)
    assert.equal(p.textContent?.length, 2)
    assert.equal(p.outerHTML, html)
  })
  it('keep unknown entities as literal', () => {
    let html = `&nonsense; &amp &amp;lt; &unknown;&amp;`
    let doc = parseHtmlDocument(html)
    assert.equal(doc.textContent, `&nonsense; & &lt; &unknown;&`)
    assert.equal(doc.outerHTML, html)
  })
  it('decode legacy named entities without trailing semicolon', () => {
    let html = `&ampx &amp= &amp &copy 2020 &notit &not &notin; &AMP &lt`
    let doc = parseHtmlDocument(html)
    assert.equal(doc.textContent, `&x &= & © 2020 ¬it ¬ ∉ & <`)
    assert.equal(doc.outerHTML, html)
  })
  it('replace invalid numeric code point with replacement character', () => {
    let doc = parseHtmlDocument(`&#x110000;&#xD800;&#0;`)
    assert.equal(doc.textContent, `\uFFFD\uFFFD\uFFFD`)
  })
  it('decode numeric entity without trailing semicolon', () => {
    let doc = parseHtmlDocument(`&#39 &#65 &#x41 &#65C`)
    assert.equal(doc.textContent, `' A A AC`)
  })
  it('stop numeric entity at first non-digit and consume optional semicolon', () => {
    let doc = parseHtmlDocument(`&#12g; &#65C`)
    assert.equal(doc.textContent, `\fg; AC`)
  })
  it('replace invalid numeric code point without semicolon', () => {
    let doc = parseHtmlDocument(`&#0 &#x110000 &#xD800`)
    assert.equal(doc.textContent, `\uFFFD \uFFFD \uFFFD`)
  })
  it('keep numeric entity without digits as literal', () => {
    let doc = parseHtmlDocument(`&#; &#x;`)
    assert.equal(doc.textContent, `&#; &#x;`)
  })
  it('map c1 control numeric references to windows-1252', () => {
    let doc = parseHtmlDocument(`&#128; &#x80; &#130; &#159; &#129;`)
    assert.equal(doc.textContent, `€ € ‚ Ÿ \u0081`)
  })
})
