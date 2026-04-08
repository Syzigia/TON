type LruCacheOptions<V> = {
  maxEntries: number
  maxSize?: number
  sizeOf?: (value: V) => number
}

type LruCacheEntry<V> = {
  value: V
  size: number
}

export class LruCache<K, V> {
  private readonly maxEntries: number
  private readonly maxSize: number
  private readonly sizeOf: (value: V) => number
  private readonly entries = new Map<K, LruCacheEntry<V>>()
  private totalSize = 0

  constructor(options: LruCacheOptions<V>) {
    this.maxEntries = options.maxEntries
    this.maxSize = options.maxSize ?? Number.POSITIVE_INFINITY
    this.sizeOf = options.sizeOf ?? (() => 1)
  }

  get(key: K): V | null {
    const entry = this.entries.get(key)
    if (!entry) {
      return null
    }

    this.entries.delete(key)
    this.entries.set(key, entry)
    return entry.value
  }

  set(key: K, value: V): boolean {
    const size = Math.max(0, this.sizeOf(value))
    if (size > this.maxSize) {
      this.delete(key)
      return false
    }

    const existing = this.entries.get(key)
    if (existing) {
      this.totalSize -= existing.size
      this.entries.delete(key)
    }

    this.entries.set(key, { value, size })
    this.totalSize += size
    this.evictOverflow()
    return true
  }

  delete(key: K) {
    const existing = this.entries.get(key)
    if (!existing) {
      return false
    }

    this.totalSize -= existing.size
    this.entries.delete(key)
    return true
  }

  private evictOverflow() {
    while (
      this.entries.size > this.maxEntries ||
      this.totalSize > this.maxSize
    ) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey === undefined) {
        return
      }

      this.delete(oldestKey)
    }
  }
}
