import { Pencil, Trash2 } from "lucide-react";
import type { InvestmentAssetRow, InvestmentOperationRow } from "../../types/app";
import { formatDateBR } from "../../lib/date";
import { decimalToCents } from "../../lib/money";
import { formatInvestmentCents } from "../../lib/format";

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
  return <div className="investment-asset-actions">
    {history.length > 0 && <details className="investment-history">
      <summary>Histórico de operações ({history.length})</summary>
      <ul>{history.map((operation) => {
        const total = decimalToCents(operation.gross_amount) + (operation.operation_type === "sell" ? -decimalToCents(operation.fees) : decimalToCents(operation.fees));
        return <li key={operation.id}>
          <span><strong>{OPERATION_LABEL[operation.operation_type]}</strong><small>{formatDateBR(operation.operation_date)} · {Number(operation.quantity).toLocaleString("pt-BR", { maximumFractionDigits: 8 })} un.</small></span>
          <b className="numeric">{formatInvestmentCents(total, asset.currency)}</b>
          <button type="button" className="icon-button" aria-label={`Excluir ${OPERATION_LABEL[operation.operation_type].toLowerCase()} de ${formatDateBR(operation.operation_date)}`} disabled={busy} onClick={() => onDeleteOperation(operation)}><Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /></button>
        </li>;
      })}</ul>
    </details>}
    {confirmingDelete
      ? <div className="investment-delete-confirm" role="group" aria-label={`Confirmar exclusão de ${asset.name}`}>
        <span>Excluir {asset.name} e todo o histórico de operações?</span>
        <button type="button" className="quiet-button danger-button" disabled={busy} onClick={onConfirmDelete}>Sim, excluir</button>
        <button type="button" className="quiet-button" disabled={busy} onClick={onCancelDelete}>Cancelar</button>
      </div>
      : <div className="investment-asset-buttons">
        <button type="button" className="quiet-button" disabled={busy} onClick={onEdit}><Pencil size={16} strokeWidth={1.75} aria-hidden="true" /> Editar</button>
        <button type="button" className="quiet-button danger-button" disabled={busy} onClick={onAskDelete}><Trash2 size={16} strokeWidth={1.75} aria-hidden="true" /> Excluir</button>
      </div>}
  </div>;
}
