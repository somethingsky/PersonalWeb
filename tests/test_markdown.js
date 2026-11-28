const assert = require('node:assert/strict');
const markdown = require('../public/vendor/markdown-it.min.js')({html: false, linkify: false, breaks: true});

const output = markdown.render('## 标题\n\n**重点** `npm install`\n\n- 一\n- 二\n\n<script>alert(1)</script>\n\n[危险](javascript:alert(1))');
assert.match(output, /<h2>标题<\/h2>/);
assert.match(output, /<strong>重点<\/strong>/);
assert.match(output, /<code>npm install<\/code>/);
assert.match(output, /<ul>/);
assert.doesNotMatch(output, /<script>/i);
assert.doesNotMatch(output, /href="javascript:/i);
console.log('Markdown syntax and unsafe input checks passed');
