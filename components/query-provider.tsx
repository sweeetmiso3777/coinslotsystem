"use client"

import { useEffect, useState, type ReactNode } from "react"
import { QueryClient } from "@tanstack/react-query"
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client"
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister"

const localStorageAsync = {
  getItem: (key: string) => Promise.resolve(typeof window !== "undefined" ? localStorage.getItem(key) : null),
  setItem: (key: string, value: string) => Promise.resolve(typeof window !== "undefined" ? localStorage.setItem(key, value) : undefined),
  removeItem: (key: string) => Promise.resolve(typeof window !== "undefined" ? localStorage.removeItem(key) : undefined),
}

const asyncStoragePersister = createAsyncStoragePersister({
  storage: localStorageAsync,
})

export function QueryProvider({ children }: { children: ReactNode }) {
  const [isReady, setIsReady] = useState(false)
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: Infinity,
            gcTime: 1000 * 60 * 60 * 24 * 30,
            refetchOnWindowFocus: false,
          },
        },
      }),
  )

  useEffect(() => {
    setIsReady(true)
  }, [])

  if (!isReady) return null

  return (
    <PersistQueryClientProvider client={client} persistOptions={{ persister: asyncStoragePersister }}>
      {children}
    </PersistQueryClientProvider>
  )
}

