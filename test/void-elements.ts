import {
  getElementByTagName,
  HTMLElement,
  parseHtmlDocument,
} from '../src'
import { describe, it } from 'node:test'
import * as assert from 'node:assert'

describe('void elements', () => {
  it('parse void tags without self-closing slash as body-less', () => {
    let tags = ['br', 'hr', 'area', 'col', 'track', 'wbr', 'source']
    for (let tag of tags) {
      let input = `<div><${tag}><p>x</p></div>`
      let doc = parseHtmlDocument(input)
      assert.equal(doc.outerHTML, input)

      let div = getElementByTagName(doc, 'div')!
      assert.equal(div.childNodes!.length, 2, `check ${tag}`)
      let element = div.childNodes![0] as HTMLElement
      assert.equal(element.tagName, tag)
      assert.equal(element.childNodes, undefined)
      let p = div.childNodes![1] as HTMLElement
      assert.equal(p.tagName, 'p')
      assert.equal(p.textContent, 'x')
    }
  })
})
