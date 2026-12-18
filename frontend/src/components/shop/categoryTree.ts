import type { CategoryResponse } from '../../api/catalog.ts'

export type CategoryNode = {
  category: CategoryResponse
  children: CategoryNode[]
  total: number
  depth: number
}

export function buildCategoryTree(categories: CategoryResponse[], counts: Map<number, number>): CategoryNode[] {
  const byId = new Map(categories.map((category) => [category.id, category]))
  const childrenOf = new Map<number | null, CategoryResponse[]>()
  for (const category of categories) {
    const parent =
      category.parentCategoryId != null && byId.has(category.parentCategoryId) ? category.parentCategoryId : null
    childrenOf.set(parent, [...(childrenOf.get(parent) ?? []), category])
  }
  const seen = new Set<number>()
  const build = (category: CategoryResponse, depth: number): CategoryNode => {
    seen.add(category.id)
    const children = (childrenOf.get(category.id) ?? [])
      .filter((child) => !seen.has(child.id))
      .sort(byName)
      .map((child) => build(child, depth + 1))
    const total = (counts.get(category.id) ?? 0) + children.reduce((sum, child) => sum + child.total, 0)
    return { category, children, total, depth }
  }
  const roots = (childrenOf.get(null) ?? []).sort(byName).map((category) => build(category, 0))
  for (const category of categories) {
    if (!seen.has(category.id)) {
      roots.push(build(category, 0))
    }
  }
  return roots
}

function byName(left: CategoryResponse, right: CategoryResponse) {
  return left.name.localeCompare(right.name, 'vi')
}

export type FlatCategory = { category: CategoryResponse; depth: number; path: string }

/** Tree order for admin selects. */
export function flattenCategories(categories: CategoryResponse[]): FlatCategory[] {
  const out: FlatCategory[] = []
  const walk = (nodes: CategoryNode[], prefix: string) => {
    for (const node of nodes) {
      const path = prefix ? `${prefix} › ${node.category.name}` : node.category.name
      out.push({ category: node.category, depth: node.depth, path })
      walk(node.children, path)
    }
  }
  walk(buildCategoryTree(categories, new Map()), '')
  return out
}
