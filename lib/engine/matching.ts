/**
 * Kuhn's algorithm for maximum bipartite matching.
 *
 * `edges[left]` lists the right-hand nodes that `left` can use. Passing `start`
 * extends an existing matching. Augmenting never unmatches a left node, so every
 * left node matched in `start` stays matched in the result.
 */
export interface Matching {
  size: number;
  /** Right node for each left node, or -1. */
  rightOf: number[];
  /** Left node for each right node, or -1. */
  leftOf: number[];
}

export function maximumMatching(edges: number[][], rightCount: number, start?: Matching): Matching {
  const rightOf = start ? [...start.rightOf] : edges.map(() => -1);
  const leftOf = start ? [...start.leftOf] : new Array<number>(rightCount).fill(-1);
  let size = start?.size ?? 0;

  const augment = (left: number, seen: Set<number>): boolean => {
    for (const right of edges[left]) {
      if (seen.has(right)) continue;
      seen.add(right);
      if (leftOf[right] === -1 || augment(leftOf[right], seen)) {
        rightOf[left] = right;
        leftOf[right] = left;
        return true;
      }
    }
    return false;
  };

  for (let left = 0; left < edges.length; left++) {
    if (rightOf[left] === -1 && augment(left, new Set())) size++;
  }
  return { size, rightOf, leftOf };
}
