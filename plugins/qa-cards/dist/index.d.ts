export declare const DEFAULT_WPM: number
export declare function normalizeIndent(src: string): string
export declare function markdownToText(md: string): string
export declare function cardSlug(title: string): string
export declare function anchorIds(titles: string[]): string[]
export declare function countWords(str: string): number
export declare function minutesFor(words: number, wpm?: number): number
export declare function toText(node: unknown): string
export declare function matchQuestion(li: unknown): unknown
export declare function transformTree(tree: unknown, opts?: { wpm?: number }): number
export declare function transformQaPairs(tree: unknown): number
export declare function transformTopicIndex(tree: unknown): boolean
export declare function transformMissingLinks(
  tree: unknown,
  file?: unknown,
): { related: "none" | "chips" | "removed"; unlinked: number; dropped: string[] }
export declare function QaCards(opts?: { wordsPerMinute?: number }): { name: string }
export default QaCards
