import './attribute'
import './entities'
import './hang'
import './implicit-close'
import './comment'
import './void-elements'
import './self-closing'
import { testAll } from './main'

testAll([
  'examples/min.html',
  'examples/list.html',
  'examples/xhtml.html',
  'examples/extra-string-quote.html',
  'examples/multi-line-element.html',
  'examples/escape-attribute-quote.html',
  'examples/inline-style.html',
])
