import { useTranslation } from 'react-i18next';
import type { Document } from './types';
import { StatusBadge } from '../../components/ui/StatusBadge';

function safeUrl(url: string) {
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try { const parsed = new URL(url); return ['http:', 'https:'].includes(parsed.protocol) ? url : null; } catch { return null; }
}
export function DocumentList({ documents }: { documents: Document[] }) {
  const { t } = useTranslation();
  return <section><h2>{t('doctor.documents')}</h2>{!documents.length ? <p>{t('doctor.noDocuments')}</p> :
    <ul className="workspace-list">{documents.map((document) => {
      const url = safeUrl(document.fileUrl);
      return <li key={document.id}><span>{url ? <a href={url} target="_blank" rel="noopener noreferrer">{document.fileName}</a> : document.fileName}</span><StatusBadge status={document.status} /></li>;
    })}</ul>}</section>;
}
