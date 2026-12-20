# Coding conventions

## TypeScript / JavaScript
- 預設用 `const` + 箭頭函數定義函數：`const foo = (a: number): string => { ... }`
- 不要用 `function foo() {}` 宣告式寫法（例外：需要 hoisting 或 generator 時）
- callback 一律用箭頭函數
- 改完程式碼後執行 `npx eslint .` 確認沒有錯誤