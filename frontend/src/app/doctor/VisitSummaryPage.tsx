import { Link, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useLoad } from './useLoad';
import { InlineState } from '../../components/ui/InlineState';

interface Summary { bookingId: string; note: string; instructions: string; updatedAt: string; doctor: { fullName: string } }
export function VisitSummariesPage() {
  const { t, i18n } = useTranslation();
  const { data, loading, error } = useLoad<Summary[]>('/visits');
  return <section><h1>{t('doctor.summaries')}</h1>{loading ? <InlineState type="loading" title={t('common.loading')} /> : error ? <InlineState type="error" title={t('common.error')} message={t('common.requestFailed')} /> : !data?.length ? <p>{t('common.noData')}</p> :
    <ul className="workspace-list">{data.map((summary) => <li key={summary.bookingId}><Link to={`/visits/${summary.bookingId}`}>{summary.doctor.fullName} · {new Date(summary.updatedAt).toLocaleDateString(i18n.language)}</Link></li>)}</ul>}</section>;
}
export default function VisitSummaryPage() {
  const { bookingId = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { data, loading, error } = useLoad<Summary>(`/visits/${encodeURIComponent(bookingId)}`);
  if (loading) return <InlineState type="loading" title={t('common.loading')} />;
  if (error || !data) return <InlineState type="error" title={t('common.error')} message={t('common.requestFailed')} />;
  return <article className="workspace-card workspace-note"><Link to="/visits">{t('doctor.summaries')}</Link><h1>{t('doctor.summary')}</h1><h2>Sehaty</h2><p>{data.doctor.fullName} · {new Date(data.updatedAt).toLocaleDateString(i18n.language)}</p><h3>{t('doctor.note')}</h3><p>{data.note}</p><h3>{t('doctor.instructions')}</h3><p>{data.instructions}</p></article>;
}
