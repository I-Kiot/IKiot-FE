'use client'

import { useCustomers } from '../../_context/customers-provider'
import { CustomersMutateDialog } from './customers-mutate-dialog'
import { CustomersDeleteDialog } from './customers-delete-dialog'
import { CustomersDebtLedgerDialog } from './customers-debt-ledger-dialog'
import { CollectDebtDialog } from '@/components/customer-debt/collect-debt-dialog'

export function CustomersDialogs() {
  const { open, setOpen, currentRow, setCurrentRow, selectedIds, refetch } = useCustomers()

  return (
    <>
      <CustomersMutateDialog
        key="customer-add"
        open={open === 'add'}
        onOpenChange={(v) => {
          if (!v) setOpen(null)
        }}
      />
      {currentRow && (
        <CustomersMutateDialog
          key="customer-edit"
          open={open === 'edit'}
          onOpenChange={(v) => {
            if (!v) {
              setOpen(null)
              setCurrentRow(null)
            }
          }}
          currentRow={currentRow}
        />
      )}
      <CustomersDebtLedgerDialog
        open={open === 'debtLedger'}
        onOpenChange={(v) => {
          if (!v) {
            setOpen(null)
            setCurrentRow(null)
          }
        }}
        customer={currentRow}
      />
      {currentRow && (
        <CollectDebtDialog
          open={open === 'collectDebt'}
          onOpenChange={(v) => {
            if (!v) {
              setOpen(null)
              setCurrentRow(null)
            }
          }}
          customerId={currentRow.id}
          customerName={currentRow.name}
          outstanding={currentRow.outstandingDebt ?? 0}
          onDone={refetch}
        />
      )}
      <CustomersDeleteDialog
        open={open === 'delete' || open === 'deleteMany'}
        mode={open === 'deleteMany' ? 'deleteMany' : 'delete'}
        onOpenChange={(v) => {
          if (!v) {
            setOpen(null)
            setCurrentRow(null)
          }
        }}
        currentRow={currentRow}
        selectedIds={selectedIds}
      />
    </>
  )
}
