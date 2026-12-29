import {
  config,
  getElementByTagName,
  HTMLElement,
  parseHtmlDocument,
  Text,
} from '../src'
import { test } from 'node:test'
import * as assert from 'node:assert'

test('implicitly close li', () => {
  let input = `<ul><li>one<li>two</ul>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  let ul = getElementByTagName(doc, 'ul')!
  let items = ul.childNodes!.filter(
    (node): node is HTMLElement =>
      node instanceof HTMLElement && node.isTagName('li'),
  )
  assert.equal(items.length, 2)
  assert.equal(items[0].textContent, 'one')
  assert.equal(items[1].textContent, 'two')
  assert.equal(items[0].notClosed, true)
  assert.equal(items[1].notClosed, true)

  config.autoRepair = true
  try {
    assert.equal(doc.outerHTML, `<ul><li>one</li><li>two</li></ul>`)
  } finally {
    config.autoRepair = false
  }
})

test('keep nested list inside li', () => {
  let input = `<ul><li>one<ul><li>two</ul></ul>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  let ul = getElementByTagName(doc, 'ul')!
  let items = ul.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(items.length, 1)
  let li = items[0]
  assert.equal(li.tagName, 'li')
  assert.equal(li.childNodes!.length, 2)
  assert.ok(li.childNodes![0] instanceof Text)
  assert.equal(li.childNodes![0].textContent, 'one')

  let nestedUl = li.childNodes![1] as HTMLElement
  assert.equal(nestedUl.tagName, 'ul')
  assert.equal(nestedUl.childNodes!.length, 1)
  let nestedLi = nestedUl.childNodes![0] as HTMLElement
  assert.equal(nestedLi.tagName, 'li')
  assert.equal(nestedLi.textContent, 'two')
})

test('implicitly close td and tr', () => {
  let input = `<table><tr><td>a<td>b<tr><th>c</tr></table>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  let table = getElementByTagName(doc, 'table')!
  let rows = table.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(rows.length, 2)
  assert.ok(rows.every((row) => row.tagName === 'tr'))
  let row1 = rows[0]
  let row2 = rows[1]
  assert.equal(row1.notClosed, true)
  assert.equal(row2.notClosed, false)

  let row1Cells = row1.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(row1Cells.length, 2)
  assert.equal(row1Cells[0].tagName, 'td')
  assert.equal(row1Cells[1].tagName, 'td')
  assert.equal(row1Cells[0].childNodes!.length, 1)
  assert.ok(row1Cells[0].childNodes![0] instanceof Text)
  assert.equal(row1Cells[0].childNodes![0].textContent, 'a')
  assert.equal(row1Cells[1].childNodes!.length, 1)
  assert.ok(row1Cells[1].childNodes![0] instanceof Text)
  assert.equal(row1Cells[1].childNodes![0].textContent, 'b')

  let row2Cells = row2.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(row2Cells.length, 1)
  assert.equal(row2Cells[0].tagName, 'th')
  assert.equal(row2Cells[0].childNodes!.length, 1)
  assert.ok(row2Cells[0].childNodes![0] instanceof Text)
  assert.equal(row2Cells[0].childNodes![0].textContent, 'c')

  config.autoRepair = true
  try {
    assert.equal(
      doc.outerHTML,
      `<table><tr><td>a</td><td>b</td></tr><tr><th>c</th></tr></table>`,
    )
  } finally {
    config.autoRepair = false
  }
})

test('implicitly close p', () => {
  let input = `<p>one<p>two<div>three</div>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  let elements = doc.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(elements.length, 3)
  assert.equal(elements[0].tagName, 'p')
  assert.equal(elements[0].textContent, 'one')
  assert.equal(elements[1].tagName, 'p')
  assert.equal(elements[1].textContent, 'two')
  assert.equal(elements[2].tagName, 'div')
  assert.equal(elements[2].textContent, 'three')

  config.autoRepair = true
  try {
    assert.equal(doc.outerHTML, `<p>one</p><p>two</p><div>three</div>`)
  } finally {
    config.autoRepair = false
  }
})

test('implicitly close table sections', () => {
  let input = `<table><thead><tr><th>x<tbody><tr><td>y<tfoot><tr><td>z</table>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  let table = getElementByTagName(doc, 'table')!
  let sections = table.childNodes!.filter(
    (node): node is HTMLElement => node instanceof HTMLElement,
  )
  assert.equal(sections.length, 3)
  assert.equal(sections[0].tagName, 'thead')
  assert.equal(sections[1].tagName, 'tbody')
  assert.equal(sections[2].tagName, 'tfoot')

  config.autoRepair = true
  try {
    assert.equal(
      doc.outerHTML,
      `<table><thead><tr><th>x</th></tr></thead><tbody><tr><td>y</td></tr></tbody><tfoot><tr><td>z</td></tr></tfoot></table>`,
    )
  } finally {
    config.autoRepair = false
  }
})

test('implicitly close option and optgroup', () => {
  let input = `<select><optgroup><option>a<option>b<optgroup><option>c</select>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  config.autoRepair = true
  try {
    assert.equal(
      doc.outerHTML,
      `<select><optgroup><option>a</option><option>b</option></optgroup><optgroup><option>c</option></optgroup></select>`,
    )
  } finally {
    config.autoRepair = false
  }
})

test('implicitly close rt and rp', () => {
  let input = `<ruby>base<rp>(<rt>text<rp>)</ruby>`
  let doc = parseHtmlDocument(input)
  assert.equal(doc.outerHTML, input)

  config.autoRepair = true
  try {
    assert.equal(
      doc.outerHTML,
      `<ruby>base<rp>(</rp><rt>text</rt><rp>)</rp></ruby>`,
    )
  } finally {
    config.autoRepair = false
  }
})
