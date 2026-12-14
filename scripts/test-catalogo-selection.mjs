import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { createRequire } from 'node:module'
import ts from 'typescript'
const require = createRequire(import.meta.url)
const product = (id, name, provider, test = false) => ({ id, nombre: name, activo: true, esDatoPrueba: test, stockActual: 10, precioVenta: 20, publicadoWeb: false, ventaLibreWeb: false, imagenWeb: null, categoria: { id: 1, nombre: 'Categoría real', activo: true }, proveedores: provider ? [{ proveedor: { id: provider, nombre: `Proveedor ${provider}` } }] : [] })
// Isolated UI state: selecting a row must stage both flags without persisting data.
let state = ['products', [product(1, 'Producto A', 7), product(2, 'Producto B', 8), product(3, 'Prueba', null, true)], true, [], [], '', [], 'all', 'all', 'all', 'supplier', 'all', 'all', false, null, {}]
let cursor = 0
const fakeReact = { ...require('react'), useState: () => { const i = cursor++; return [state[i], v => { state[i] = typeof v === 'function' ? v(state[i]) : v }] }, useEffect: () => {}, useCallback: fn => fn }
const modules = { react: fakeReact, '@/components/sidebar': { Sidebar: () => null }, sonner: { toast: {} }, 'next/image': { default: () => null }, './tienda-panel': { TiendaPanel: () => null }, './foto-dialog': { CatalogoFotoDialog: () => null } }
const source = ts.transpileModule(readFileSync('app/admin/catalogo/page.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText
const context = { exports: {}, require: key => modules[key] || require(key) }
vm.runInNewContext(source, context)
function render() { cursor = 0; return context.exports.default() }
function elements(node, found = []) { if (!node || typeof node !== 'object') return found; if (Array.isArray(node)) { node.forEach(n => elements(n, found)); return found } if (node.props) { found.push(node); elements(node.props.children, found) } return found }
function checkboxes(tree) { return elements(tree).filter(n => n.type === 'input' && n.props.type === 'checkbox') }
let boxes = checkboxes(render())
boxes[0].props.onChange({ target: { checked: true } })
assert.deepEqual(Array.from(state[6]), [1, 2])
boxes = checkboxes(render())
assert.equal(boxes[2].props.checked, true)
assert.equal(boxes[3].props.checked, true)
assert.equal(boxes[5].props.checked, true)
assert.equal(boxes[6].props.checked, true)
assert.equal(boxes[7].props.disabled, true) // test row remains internal
boxes[0].props.onChange({ target: { checked: false } })
boxes = checkboxes(render())
assert.equal(boxes[2].props.checked, false)
assert.equal(boxes[3].props.checked, false)
state[8] = '7' // supplier filter
let tree = render()
assert.equal(elements(tree).filter(n => n.type === 'article').length, 1)
state[8] = 'none'
tree = render()
assert.equal(elements(tree).filter(n => n.type === 'article').length, 1)
assert.ok(elements(tree).some(n => n.type === 'h2' && n.props.children[0] === 'Sin proveedor asignado'))
console.log('PASS: select all stages both flags, deselection restores state, test rows excluded, supplier sections filter')
