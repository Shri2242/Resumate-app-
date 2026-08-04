import { PrismaClient } from '@prisma/client'

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined
}

function createClient(): PrismaClient {
  return new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })
}

function getClient(): PrismaClient {
  if (!global.__prisma) {
    global.__prisma = createClient()
  }
  return global.__prisma
}

function isClosingError(err: unknown): boolean {
  const msg = (err as any)?.message ?? ''
  return (
    msg.includes('Database is closing') ||
    msg.includes('SQLITE_MISUSE') ||
    msg.includes('database is locked')
  )
}

async function withReconnect<T>(fn: (client: PrismaClient) => Promise<T>): Promise<T> {
  try {
    return await fn(getClient())
  } catch (err) {
    if (isClosingError(err) && process.env.NODE_ENV !== 'production') {
      // Destroy the stale client and create a fresh one
      try { await global.__prisma?.$disconnect() } catch { /* ignore */ }
      global.__prisma = undefined
      global.__prisma = createClient()
      // Retry once with fresh client
      return await fn(getClient())
    }
    throw err
  }
}

/**
 * Proxy that wraps every Prisma model accessor so that "Database is closing"
 * errors from SQLite hot-reload are caught and retried automatically.
 */
function makeDbProxy(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_target, prop: string) {
      const client = getClient()
      const value = (client as any)[prop]

      // For model accessors (e.g. db.user, db.profile), return a proxy
      // that wraps every method call with withReconnect
      if (
        typeof value === 'object' &&
        value !== null &&
        !prop.startsWith('$') &&
        !prop.startsWith('_')
      ) {
        return new Proxy(value, {
          get(modelTarget, methodName: string) {
            const method = (modelTarget as any)[methodName]
            if (typeof method !== 'function') return method
            return (...args: unknown[]) =>
              withReconnect(c => (c as any)[prop][methodName](...args))
          },
        })
      }

      // For $-prefixed methods ($connect, $disconnect, $transaction, etc.)
      if (typeof value === 'function') {
        return (...args: unknown[]) =>
          withReconnect(c => (c as any)[prop](...args))
      }

      return value
    },
  })
}

// In production, use a plain client. In dev, use the reconnecting proxy.
export const db: PrismaClient =
  process.env.NODE_ENV === 'production'
    ? createClient()
    : makeDbProxy()