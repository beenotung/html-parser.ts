import { Command, Comment, parseHtmlDocument } from '../src'
import { describe, it } from 'node:test'
import * as assert from 'node:assert'

describe('comment and command prefix', () => {
  it('parse html comment', () => {
    let doc = parseHtmlDocument(`<!-- note -->`)
    let child = doc.childNodes![0]
    assert.ok(child instanceof Comment)
    assert.equal(child.content, ' note ')
  })

  it('parse incomplete comment prefix as command', () => {
    let doc = parseHtmlDocument(`<!-x>`)
    let child = doc.childNodes![0]
    assert.ok(child instanceof Command)
    assert.ok(!(child instanceof Comment))
  })

  it('parse doctype command', () => {
    let doc = parseHtmlDocument(`<!DOCTYPE html>`)
    let child = doc.childNodes![0]
    assert.ok(child instanceof Command)
  })
})
