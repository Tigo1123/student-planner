// Whether another transaction got in the way, so the same work can be tried again.
// Prisma reports this as P2034, except for raw queries, where the driver's error holds the reason.
export function isTransactionConflict(error) {
  return error?.code === "P2034"
    || (error?.code === "P2010" && error.meta?.driverAdapterError?.cause?.kind === "TransactionWriteConflict");
}
