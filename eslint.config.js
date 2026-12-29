import ts from 'typescript-eslint'
export default [
 {ignores:['node_modules','dist','work','test-results','.venv']},
 ...ts.configs.recommended,
 {files:['**/*.{ts,tsx}'],rules:{'no-debugger':'error','no-constant-binary-expression':'error','no-empty':'error'}}
]
