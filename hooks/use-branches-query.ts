"use client"

import { useEffect } from "react"
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  type DocumentData,
  type QuerySnapshot,
  type QueryDocumentSnapshot,
} from "firebase/firestore"
import { nanoid } from "nanoid"
import { useQueryClient, useMutation, useQuery } from "@tanstack/react-query"
import { db } from "@/lib/firebase"
import type { Branch, BranchData } from "@/types/branch"

const BRANCHES_KEY = ["branches"] as const

function fromFirestore(docId: string, data: Omit<Branch, "id">): BranchData {
  return {
    id: docId,
    branch_manager: data.branch_manager,
    created_at: data.created_at.toDate(),
    date_of_harvest: data.date_of_harvest.toDate(),
    location: data.location,
    share: data.share,
  }
}

function toFirestoreInput(data: {
  branch_manager: string
  location: string
  harvest_day_of_month: number
  share: number
}) {
  const now = new Date()
  const harvestDate = new Date(now)
  const day = Math.min(Math.max(1, data.harvest_day_of_month), 31)
  harvestDate.setDate(day)
  if (harvestDate < now) {
    harvestDate.setMonth(harvestDate.getMonth() + 1)
  }
  return {
    branch_manager: data.branch_manager,
    location: data.location,
    share: data.share,
    created_at: serverTimestamp(),
    date_of_harvest: harvestDate,
  }
}

export function useBranchesQuery() {
  const queryClient = useQueryClient()

  const queryResult = useQuery<BranchData[]>({
    queryKey: BRANCHES_KEY,
    queryFn: async () => {
      // Initial data comes via subscription; return empty to satisfy types
      return [] as BranchData[]
    },
    initialData: [] as BranchData[],
    staleTime: Infinity,
  })

  useEffect(() => {
    const ref = collection(db, "Branches")
    const q = query(ref, orderBy("created_at", "desc"))
    const unsubscribe = onSnapshot(q, (snapshot: QuerySnapshot<DocumentData>) => {
      const next = snapshot.docs.map((d: QueryDocumentSnapshot<DocumentData>) => {
        const data = d.data() as Omit<Branch, "id">
        return fromFirestore(d.id, data)
      })
      queryClient.setQueryData(BRANCHES_KEY, next)
    })
    return () => unsubscribe()
  }, [queryClient])
  return {
    branches: (queryClient.getQueryData<BranchData[]>(BRANCHES_KEY) || []) as BranchData[],
    isLoading: queryResult.isLoading,
    error: queryResult.error as Error | null,
  }
}

export type UseBranchesQueryReturn = ReturnType<typeof useBranchesQuery>

export function useAddBranch() {
  const queryClient = useQueryClient()
  return useMutation<string, Error, {
    branch_manager: string
    location: string
    harvest_day_of_month: number
    share: number
  }, { previous: BranchData[] }>({
    mutationFn: async (input) => {
      const id = nanoid()
      const ref = doc(collection(db, "Branches"), id)
      await setDoc(ref, toFirestoreInput(input))
      return id
    },
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: BRANCHES_KEY })
      const previous = queryClient.getQueryData<BranchData[]>(BRANCHES_KEY) || []
      const now = new Date()
      const optimistic: BranchData = {
        id: `tmp_${nanoid(8)}`,
        branch_manager: input.branch_manager,
        location: input.location,
        share: input.share,
        created_at: now,
        date_of_harvest: (() => {
          const d = new Date(now)
          const day = Math.min(Math.max(1, input.harvest_day_of_month), 31)
          d.setDate(day)
          if (d < now) d.setMonth(d.getMonth() + 1)
          return d
        })(),
      }
      queryClient.setQueryData(BRANCHES_KEY, [optimistic, ...previous])
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(BRANCHES_KEY, ctx.previous)
    },
  })
}

export function useUpdateBranch() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, {
    id: string
    data: {
      branch_manager: string
      location: string
      harvest_day_of_month: number
      share: number
    }
  }, { previous: BranchData[] }>({
    mutationFn: async ({ id, data }) => {
      const ref = doc(db, "Branches", id)
      const now = new Date()
      const day = Math.min(Math.max(1, data.harvest_day_of_month), 31)
      const nextHarvest = new Date(now)
      nextHarvest.setDate(day)
      if (nextHarvest < now) nextHarvest.setMonth(nextHarvest.getMonth() + 1)
      await updateDoc(ref, {
        branch_manager: data.branch_manager,
        location: data.location,
        share: data.share,
        date_of_harvest: nextHarvest,
      })
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: BRANCHES_KEY })
      const previous = queryClient.getQueryData<BranchData[]>(BRANCHES_KEY) || []
      const now = new Date()
      const day = Math.min(Math.max(1, data.harvest_day_of_month), 31)
      const nextHarvest = new Date(now)
      nextHarvest.setDate(day)
      if (nextHarvest < now) nextHarvest.setMonth(nextHarvest.getMonth() + 1)
      queryClient.setQueryData(
        BRANCHES_KEY,
        previous.map((b: BranchData) =>
          b.id === id
            ? {
                ...b,
                branch_manager: data.branch_manager,
                location: data.location,
                share: data.share,
                date_of_harvest: nextHarvest,
              }
            : b,
        ),
      )
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(BRANCHES_KEY, ctx.previous)
    },
  })
}

export function useDeleteBranch() {
  const queryClient = useQueryClient()
  return useMutation<void, Error, string, { previous: BranchData[] }>({
    mutationFn: async (id: string) => {
      const ref = doc(db, "Branches", id)
      await deleteDoc(ref)
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: BRANCHES_KEY })
      const previous = queryClient.getQueryData<BranchData[]>(BRANCHES_KEY) || []
      queryClient.setQueryData(
        BRANCHES_KEY,
        previous.filter((b: BranchData) => b.id !== id),
      )
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(BRANCHES_KEY, ctx.previous)
    },
  })
}

