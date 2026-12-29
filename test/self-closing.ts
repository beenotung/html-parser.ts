import {
  getElementByTagName,
  getElementsByTagName,
  HTMLElement,
  parseHtmlDocument,
} from '../src'
import { describe, it } from 'node:test'
import * as assert from 'node:assert'

describe('self-closing elements', () => {
  it('parse self-closing br as body-less', () => {
    let input = `<div><br/><p>x</p></div>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)

    let div = getElementByTagName(doc, 'div')!
    assert.equal(div.childNodes!.length, 2)
    let br = div.childNodes![0] as HTMLElement
    assert.ok(br instanceof HTMLElement)
    assert.equal(br.tagName, 'br')
    assert.equal(br.noBody, true)
    assert.equal(br.childNodes, undefined)

    let p = div.childNodes![1] as HTMLElement
    assert.equal(p.tagName, 'p')
    assert.equal(p.textContent, 'x')
  })

  it('parse self-closing void tags with space', () => {
    let input = `<div><wbr /><source src="a" /><p>x</p></div>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)

    let div = getElementByTagName(doc, 'div')!
    assert.equal(div.childNodes!.length, 3)
    let wbr = div.childNodes![0] as HTMLElement
    assert.equal(wbr.tagName, 'wbr')
    assert.equal(wbr.noBody, true)
    let source = div.childNodes![1] as HTMLElement
    assert.equal(source.tagName, 'source')
    assert.equal(source.attributes!.getValue('src'), 'a')
    assert.equal(source.noBody, true)
  })

  it('parse self-closing svg child', () => {
    let input = `<svg viewBox="0 0 10 10"><path d="M0 0"/><path/></svg>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)

    let svg = getElementByTagName(doc, 'svg')!
    assert.equal(svg.childNodes!.length, 2)
    let paths = getElementsByTagName(svg, 'path')
    assert.equal(paths.length, 2)
    assert.equal(paths[0].tagName, 'path')
    assert.equal(paths[0].attributes!.getValue('d'), 'M0 0')
    assert.equal(paths[0].noBody, true)
    assert.equal(paths[0].childNodes, undefined)
    assert.equal(paths[1].noBody, true)
    assert.equal(paths[1].childNodes, undefined)
  })

  it('parse self-closing div without nesting following content', () => {
    let input = `<div/><p>x</p>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)
    assert.equal(doc.childNodes!.length, 2)

    let div = doc.childNodes![0] as HTMLElement
    assert.equal(div.tagName, 'div')
    assert.equal(div.noBody, true)
    assert.equal(div.childNodes, undefined)
    let p = doc.childNodes![1] as HTMLElement
    assert.equal(p.tagName, 'p')
    assert.equal(p.textContent, 'x')
  })
})

describe('unquoted attribute value', () => {
  it('keep slash inside unquoted value', () => {
    let input = `<a href=foo/bar>x</a>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)

    let a = getElementByTagName(doc, 'a')!
    assert.equal(a.attributes!.getValue('href'), 'foo/bar')
    assert.equal(a.textContent, 'x')
  })

  it('keep leading slash inside unquoted value', () => {
    let input = `<img src=/static/a.png>`
    let doc = parseHtmlDocument(input)
    assert.equal(doc.outerHTML, input)

    let img = getElementByTagName(doc, 'img')!
    assert.equal(img.attributes!.getValue('src'), '/static/a.png')
  })
})
