# HTML tokenizer for repository checks

`tokenizer.mjs` bundles the tokenizer from [parse5 8.1.1](https://www.npmjs.com/package/parse5/v/8.1.1), the namespace and tokenizer-mode handling from [parse5-sax-parser 8.0.1](https://www.npmjs.com/package/parse5-sax-parser/v/8.0.1), and [entities 9.0.0](https://www.npmjs.com/package/entities/v/9.0.0). Together they handle HTML attribute quoting, character references, comments, and CDATA in foreign content. The development tools load this ESM file offline. The production plugin has no dependency on it.

To reproduce the bundle, run these commands in a POSIX shell in an empty temporary directory.

```sh
npm install --ignore-scripts --no-audit --no-fund --save-exact parse5@8.1.1 parse5-sax-parser@8.0.1 entities@9.0.0 esbuild@0.25.12
printf '%s\n' "export { ParserFeedbackSimulator } from './node_modules/parse5-sax-parser/dist/parser-feedback-simulator.js';" "export { TokenizerMode } from 'parse5';" "export { decodeHTMLAttribute } from 'entities';" > entry.mjs
./node_modules/.bin/esbuild entry.mjs --bundle --format=esm --platform=node --target=node24 --minify --legal-comments=none --outfile=tokenizer.mjs
```

On update, retain the [upstream licenses](LICENSE) from all three bundled packages. esbuild is used only to regenerate the file.
