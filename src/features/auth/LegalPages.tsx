import { ArrowLeft } from "lucide-react";
import type { LegalDocument } from "./legal";

type LegalPageProps = {
  document: LegalDocument;
  onBack: () => void;
};

/** Documento legal exibido dentro do app, com volta para o login. */
export function LegalPage(props: LegalPageProps) {
  const { document } = props;
  return (
    <article className="legal-page" aria-labelledby="legal-title">
      <button type="button" className="text-button legal-back" onClick={props.onBack}>
        <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" /> Voltar para o login
      </button>
      <h1 id="legal-title">{document.title}</h1>
      <p className="muted-copy">{document.updatedAt}</p>
      <p className="legal-intro">{document.intro}</p>
      {document.sections.map((section) => (
        <section key={section.heading} aria-label={section.heading}>
          <h2>{section.heading}</h2>
          {section.paragraphs.map((paragraph) => (
            <p key={paragraph.slice(0, 32)}>{paragraph}</p>
          ))}
        </section>
      ))}
    </article>
  );
}
