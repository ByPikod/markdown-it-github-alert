import type MarkdownIt from 'markdown-it'
import type Renderer from 'markdown-it/lib/renderer'
import type Token from 'markdown-it/lib/token'
import { matchAlertType } from './parser'
import { renderClosing, renderOpening } from './renderer'
import type StateBlock from 'markdown-it/lib/rules_block/state_block'
import { type RuleBlock } from 'markdown-it/lib/parser_block'

/**
 * Renders the token opening to HTML.
 * @param token Tokens
 * @param idx Token index
 * @param options MarkdownIt options
 * @param env Environment
 * @param self Renderer
 */
export function renderBlockquoteOpen (
  tokens: Token[],
  idx: number,
  options: MarkdownIt.Options,
  env: any,
  self: Renderer
): string {
  // Check if the token is an alert token
  const token = tokens[idx]
  if (token.meta !== null && token.meta.alertType !== null) return renderOpening(token.meta.alertType)

  // Return the default closing tag if it is not an alert token
  return '<blockquote>'
}

/**
 * Renders the token closing to HTML.
 * @param token Tokens
 * @param idx Token index
 * @param options MarkdownIt options
 * @param env Environment
 * @param self Renderer
 */
export function renderBlockquoteClose (
  tokens: Token[],
  idx: number,
  options: MarkdownIt.Options,
  env: any,
  self: Renderer
): string {
  // Check if the token is an alert token
  const token = tokens[idx]
  if (token.meta !== null && token.meta.isAlert !== null) return renderClosing()

  // Return the default closing tag if it is not an alert token
  return '</blockquote>'
}

/**
 * This is the event handler for the activition of the plugin.
 * @see https://markdown-it.github.io/markdown-it/#MarkdownIt.use
 * @param md MarkdownIt instance
 */
export function alertPlugin (md: MarkdownIt): void {
  // Add the custom renderers
  md.renderer.rules.blockquote_open = renderBlockquoteOpen
  md.renderer.rules.blockquote_close = renderBlockquoteClose

  // Find actual blockquote function
  const ruler = (md.block.ruler as any)
  const rule = ruler.__rules__.find((rule: any) => rule.name === 'blockquote')
  const actualBlockquote = rule.fn as RuleBlock
  if (typeof actualBlockquote !== 'function') throw new Error('Blockquote rule not found!')

  // Change it with the custom one
  md.block.ruler.at(
    'blockquote',
    (
      state: StateBlock,
      startLine: number,
      endLine: number,
      silent: boolean
    ): boolean => {
      // We gotta call the actual blockquote function first
      // to check if it is a blockquote or not
      const i = state.tokens.length
      const result = actualBlockquote(state, startLine, endLine, silent)
      if (!result || silent) return result

      // Last token expected to be blockquote_close if it is not silent and successful
      const tokens = state.tokens
      const lastToken = tokens[tokens.length - 1 /* array length */]
      // The original rule must have emitted a complete blockquote.
      if (lastToken.type !== 'blockquote_close') return result

      // Expect a paragraph containing the marker at the start of this quote.
      if (tokens[i + 1].type !== 'paragraph_open') return result
      const inlineToken = tokens[i + 2]
      const hasFollowingBlock = tokens[i + 4] !== lastToken
      const alertType = matchAlertType(inlineToken, hasFollowingBlock)
      if (alertType === null) return result

      if (inlineToken.content.includes('\n')) {
        inlineToken.content = inlineToken.content.split('\n').slice(1).join('\n')
      } else {
        // Remove paragraph_open, the standalone marker and paragraph_close.
        tokens.splice(i + 1, 3)
      }

      // And we should put identifiers to both opening and closing tags
      // to check if it is an alert or not when rendering
      tokens[i].meta = {
        isAlert: true,
        alertType
      }
      lastToken.meta = {
        isAlert: true
      }

      return result
    },
    { alt: ['paragraph', 'reference', 'blockquote', 'list'] }
  )
}
