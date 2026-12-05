/**
 * Simple bounded in-memory TTL cache for hot, rarely-mutated lookups
 * (e.g., auth user light profile, custom_roles, privileges, dropdowns).
 */
export class TTLCache {
    constructor({ ttlMs = 30000, maxSize = 1000 } = {}) {
        this.ttlMs = ttlMs;
        this.maxSize = maxSize;
        this.store = new Map();
    }

    get(key) {
        const entry = this.store.get(key);
        if (!entry) return undefined;
        if (Date.now() > entry.expiresAt) {
            this.store.delete(key);
            return undefined;
        }
        return entry.value;
    }

    set(key, value, customTtlMs) {
        if (this.store.size >= this.maxSize && !this.store.has(key)) {
            // Evict oldest inserted key to keep memory bounded
            const firstKey = this.store.keys().next().value;
            if (firstKey !== undefined) {
                this.store.delete(firstKey);
            }
        }
        const ttl = customTtlMs ?? this.ttlMs;
        this.store.set(key, {
            value,
            expiresAt: Date.now() + ttl,
        });
    }

    delete(key) {
        this.store.delete(key);
    }

    clear() {
        this.store.clear();
    }
}

export const userAuthCache = new TTLCache({ ttlMs: 30000, maxSize: 1000 });
export const roleCache = new TTLCache({ ttlMs: 60000, maxSize: 200 });
export const privilegeCache = new TTLCache({ ttlMs: 300000, maxSize: 200 });
export const referenceCache = new TTLCache({ ttlMs: 60000, maxSize: 200 });
