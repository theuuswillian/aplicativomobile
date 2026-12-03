import { Pencil, Trash2 } from "lucide-react";
import type { InvestmentAssetRow, InvestmentOperationRow } from "../../types/app";
import { formatDateBR } from "../../lib/date";
import { decimalToCents } from "../../lib/money";
import { formatInvestmentCents } from "../../lib/format";
import { Button, Disclosure, IconButton } from "../../components/ui";

type Props = {
  asset: InvestmentAssetRow;
  operations: readonly InvestmentOperationRow[];
  busy: boolean;
  confirmingDelete: boolean;
  onEdit: () => void;
  onAskDelete: () => void;
  onCancelDelete: () => void;
  onConfirmDelete: () => void;
  onDeleteOperation: (operation: InvestmentOperationRow) => void;
};

const OPERATION_LABEL: Record<InvestmentOperationRow["operation_type"], string> = { opening: "Posição inicial", buy: "Compra", sell: "Venda" };

/** Editar, excluir (com confirmação) e histórico de operações de um investimento. */
export function InvestmentAssetActions({ asset, operations, busy, confirmingDelete, onEdit, onAskDelete, onCancelDelete, onConfirmDelete, onDeleteOperation }: Props) {
  const history = operations.filter((operation) => operation.asset_id === asset.id).sort((a, b) => b.operation_date.localeCompare(a.operation_date));
  return <div className="mt-2 grid gap-2">
    {history.length > 0 && <Disclosure variant="inline" summary={<span className="tabular-nums">Histórico de operações ({history.length})</span>}>
      <ul className="m-0 grid list-none gap-1 p-0">{history.map((operation) => {
        const total = decimalToCents(operation.gross_amount) + (operation.operation_type === "sell" ? -decimalToCents(operation.fees) : decimalToCents(operation.fees));
        return <li key={operation.id} className="grid grid-cols-[minmax(0,1fr)_auto_44px] items-center gap-2 border-t border-border py-1 text-[13px]">
          <span className="grid min-w-0"><strong className="text-foreground">{OPERATION_LABEL[operation.operation_type]}</strong><small className="text-caption tabular-nums text-muted-foreground">{formatDateBR(operation.operation_date)} · {Number(operation.quantity).toLocaleString("pt-BR", { maximumFractionDigits: 8 })} un.</small></span>
          <b className="font-semibold tabular-nums text-foreground">{formatInvestmentCents(total, asset.currency)}</b>
          <IconButton icon={Trash2} iconSize={16} variant="ghost" className="size-11 hover:text-negative" label={`Excluir ${OPERATION_LABEL[operation.operation_type].toLowerCase()} de ${formatDateBR(operation.operation_date)}`} disabled={busy} onClick={() => onDeleteOperation(operation)} />
        </li>;
      })}</ul>
    </Disclosure>}
    {confirmingDelete
      ? <div className="flex flex-wrap items-center gap-2" role="group" aria-label={`Confirmar exclusão de ${asset.name}`}>
        <span className="basis-full text-[13px] text-muted-foreground">Excluir {asset.name} e todo o histórico de operações?</span>
        <Button variant="destructive" size="sm" className="min-h-11 lg:min-h-9" disabled={busy} onClick={onConfirmDelete}>Sim, excluir</Button>
        <Button variant="quiet" className="min-h-11 lg:min-h-9" disabled={busy} onClick={onCancelDelete}>Cancelar</Button>
      </div>
      : <div className="flex flex-wrap items-center gap-2">
        <Button variant="quiet" icon={Pencil} className="min-h-11 lg:min-h-9" disabled={busy} onClick={onEdit}>Editar</Button>
        <Button variant="danger" icon={Trash2} className="min-h-11 lg:min-h-9" disabled={busy} onClick={onAskDelete}>Excluir</Button>
      </div>}
  </div>;
}
