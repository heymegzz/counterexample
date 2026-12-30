import { Decimal as Base } from 'decimal.js'

// A difference can span a DOUBLE exponent range. DECIMAL alone needs up to
// 39 significant digits when subtracting opposite endpoints.
export const Decimal = Base.clone({ precision: 700 })
export type Decimal = Base

// Pass small integers through unchanged for configuration and v1 fixture IDs.
// Exact decimal cells and large keys use ordinary strings in portable JSON.
// Tokenize complete quoted strings first so the same text in SQL is untouched.
export function exactJSON(text: string) {
  const encoded = text.replace(
    /"(?:[^"\\]|\\.)*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/g,
    (token, offset) => {
      if (token[0] === '"' || (/^-?\d+$/.test(token) && Number.isSafeInteger(Number(token))))
        return token
      // Keep invalid JSON invalid (e.g. 01).
      if (!/^[\s,\]}]*$/.test(text.slice(offset + token.length, offset + token.length + 1)))
        return token
      return JSON.stringify(token)
    },
  )
  return JSON.parse(encoded)
}
