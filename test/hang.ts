import {
  getElementsByTagName,
  HTMLElement,
  Node,
  parseHtmlDocument,
} from '../src'
import { test } from 'node:test'
import * as assert from 'node:assert'

function countExtraClosing (node: Node): number {
  let count =
    node instanceof HTMLElement && node.extraClosing ? 1 : 0
  if (node.childNodes) {
    for (let child of node.childNodes) {
      count += countExtraClosing(child)
    }
  }
  return count
}

function assertNoChildrenOnExtraClosing (node: Node) {
  if (node instanceof HTMLElement && node.extraClosing) {
    assert.equal(node.childNodes?.length || 0, 0)
  }
  if (node.childNodes) {
    for (let child of node.childNodes) {
      assertNoChildrenOnExtraClosing(child)
    }
  }
}

test('parse closing tag with legal whitespace', () => {
  let doc = parseHtmlDocument(`<p><a href="#">text</a\n      ></p>`)
  let anchors = getElementsByTagName(doc, 'a')
  assert.equal(anchors.length, 1)
  assert.equal(anchors[0].notClosed, false)
  assert.equal(countExtraClosing(doc), 0)
  assert.equal(doc.outerHTML, `<p><a href="#">text</a></p>`)
  assert.equal(doc.minifiedOuterHTML, `<p><a href="#">text</a></p>`)
})

test('parse repeated whitespace closing tags', () => {
  let count = 20
  let html = '<a href="#">text</a\n      >\n'.repeat(count)
  let doc = parseHtmlDocument(html)
  let anchors = getElementsByTagName(doc, 'a')
  assert.equal(anchors.length, count)
  assert.ok(
    anchors.every((anchor) => !anchor.notClosed && !anchor.extraClosing),
  )
  assert.equal(countExtraClosing(doc), 0)
})

test('parse repeated unmatched closing tags', () => {
  let count = 12
  let doc = parseHtmlDocument('<p><a href="#">text</b></p>'.repeat(count))
  assert.equal(getElementsByTagName(doc, 'a').length, count)
  assertNoChildrenOnExtraClosing(doc)
})

test('parse repeated omitted optional end tags', () => {
  let count = 12
  let doc = parseHtmlDocument('<ul><li>one<li>two</ul>'.repeat(count))
  assert.equal(getElementsByTagName(doc, 'li').length, count * 2)
  assert.equal(countExtraClosing(doc), 0)
})
