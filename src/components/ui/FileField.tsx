import { useId, type ChangeEvent } from "react";
import { Paperclip } from "lucide-react";

type FileFieldProps = {
  /** Rótulo visível do campo (ex.: "Arquivo CSV ou OFX"). */
  label: string;
  accept: string;
  disabled?: boolean;
  /** Nome do arquivo escolhido, mantido pela tela; vazio quando nenhum foi escolhido. */
  fileName?: string;
  /** Recebe o arquivo escolhido (ou undefined quando a escolha é cancelada). */
  onFile: (file: File | undefined) => void;
};

/**
 * Campo de arquivo com botão em português. O seletor nativo ("Choose File") segue o idioma do
 * sistema; aqui o input continua nativo e acessível por teclado, só fica visualmente oculto.
 * O valor do input é limpo a cada escolha para permitir selecionar o mesmo arquivo de novo.
 */
export function FileField({ label, accept, disabled, fileName, onFile }: FileFieldProps) {
  const nameId = useId();
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    onFile(file);
  };
  return <label className={["file-field", disabled ? "is-disabled" : ""].filter(Boolean).join(" ")}>
    <span>{label}</span>
    <input type="file" accept={accept} disabled={disabled} onChange={handleChange} aria-describedby={nameId} />
    <span className="file-field-control" aria-hidden="true">
      <span className="file-field-button"><Paperclip size={16} strokeWidth={1.75} />Escolher arquivo</span>
      <span className="file-field-name">{fileName || "Nenhum arquivo selecionado"}</span>
    </span>
    <span className="sr-only" id={nameId}>{fileName ? `Arquivo selecionado: ${fileName}` : "Nenhum arquivo selecionado"}</span>
  </label>;
}
